import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  ColorMode,
  DebriefFinding,
  FlightLog,
  TelemetryPoint,
} from '../types/flight';
import { generateAlternativeTrajectory } from '../viewer/alternativeTrajectory';

const FT_TO_SCENE = 0.001; // 1 scene unit = 1,000 ft
const DEG_TO_RAD = Math.PI / 180;

/**
 * Create a crisp yellow circled-number sprite label for 3D finding start points.
 */
function createCircledNumberSprite(index: number): THREE.Sprite {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const center = size / 2;
    const radius = size * 0.4;

    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(index + 1), center, center + 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    transparent: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.15, 1.15, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Create a lightweight delta-wing aircraft geometry pointing along -Z.
 */
function createDeltaAircraftGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Nose to left wing to tail
    0, 0, -0.9,
    -0.65, 0, 0.55,
    0, 0, 0.3,
    // Nose to tail to right wing
    0, 0, -0.9,
    0, 0, 0.3,
    0.65, 0, 0.55,
    // Vertical tail fin
    0, 0, 0.1,
    0, 0.38, 0.55,
    0, 0, 0.55,
  ]);
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

interface FlightViewer3DProps {
  flight: FlightLog;
  currentTime: number;
  hardDeckFt: number;
  showHardDeck: boolean;
  colorMode: ColorMode;
  followAircraft: boolean;
  findings: DebriefFinding[];
  visibleAlternativeIds: Record<string, boolean>;
  showAllAlternatives: boolean;
  resetCameraKey: number;
}

function getColorForPoint(p: TelemetryPoint, mode: ColorMode, isRotary: boolean): THREE.Color {
  const c = new THREE.Color();
  if (mode === 'airspeed') {
    const minS = isRotary ? 15 : 200;
    const maxS = isRotary ? 130 : 480;
    const t = Math.max(0, Math.min(1, (p.ias_kts - minS) / (maxS - minS)));
    // Low speed: red/orange -> mid: cyan/green -> high: bright sky blue
    if (t < 0.45) {
      c.setHSL(0.02 + (t / 0.45) * 0.14, 0.95, 0.55);
    } else {
      c.setHSL(0.16 + ((t - 0.45) / 0.55) * 0.36, 0.9, 0.55);
    }
    return c;
  }
  if (mode === 'altitude') {
    const minA = isRotary ? 800 : 3000;
    const maxA = isRotary ? 2000 : 22000;
    const t = Math.max(0, Math.min(1, (p.alt_ft - minA) / (maxA - minA)));
    c.setHSL(0.05 + t * 0.55, 0.9, 0.55);
    return c;
  }
  // g_load
  const t = Math.max(0, Math.min(1, (p.g_load - 1) / 8));
  c.setHSL(0.42 - t * 0.42, 0.95, 0.55);
  return c;
}

function interpolatePoint(points: TelemetryPoint[], t: number): TelemetryPoint {
  if (points.length === 0) {
    throw new Error('No points');
  }
  if (t <= points[0].t) return points[0];
  if (t >= points[points.length - 1].t) return points[points.length - 1];

  // Binary search
  let lo = 0;
  let hi = points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const a = points[lo];
  const b = points[hi];
  const span = b.t - a.t;
  const f = span > 0 ? (t - a.t) / span : 0;

  // Shortest heading interpolation
  let dh = ((b.heading_deg - a.heading_deg + 540) % 360) - 180;
  if (dh < -180) dh += 360;

  return {
    ...a,
    t,
    x_ft: a.x_ft + (b.x_ft - a.x_ft) * f,
    y_ft: a.y_ft + (b.y_ft - a.y_ft) * f,
    z_ft: a.z_ft + (b.z_ft - a.z_ft) * f,
    alt_ft: a.alt_ft + (b.alt_ft - a.alt_ft) * f,
    ias_kts: a.ias_kts + (b.ias_kts - a.ias_kts) * f,
    pitch_deg: a.pitch_deg + (b.pitch_deg - a.pitch_deg) * f,
    bank_deg: a.bank_deg + (b.bank_deg - a.bank_deg) * f,
    heading_deg: (a.heading_deg + dh * f + 360) % 360,
    g_load: a.g_load + (b.g_load - a.g_load) * f,
  };
}

function applyAircraftOrientation(
  obj: THREE.Object3D,
  headingDeg: number,
  pitchDeg: number,
  bankDeg: number
) {
  // Local aircraft convention: -Z is nose forward, +Y is up (lift vector), +X is right wing.
  // Heading 0 = North (-Z), 90 = East (+X) -> yaw = -headingDeg
  const euler = new THREE.Euler(
    pitchDeg * DEG_TO_RAD,
    -headingDeg * DEG_TO_RAD,
    -bankDeg * DEG_TO_RAD,
    'YXZ'
  );
  obj.quaternion.setFromEuler(euler);
}

export const FlightViewer3D: React.FC<FlightViewer3DProps> = ({
  flight,
  currentTime,
  hardDeckFt,
  showHardDeck,
  colorMode,
  followAircraft,
  findings,
  visibleAlternativeIds,
  showAllAlternatives,
  resetCameraKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Refs for mutable scene objects
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const aircraftGroupRef = useRef<THREE.Group | null>(null);
  const dropLineRef = useRef<THREE.Line | null>(null);
  const adversaryMarkerRef = useRef<THREE.Group | null>(null);
  const hardDeckGroupRef = useRef<THREE.Group | null>(null);
  const trackGroupRef = useRef<THREE.Group | null>(null);
  const altTrackGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);

  const prevTrackTargetRef = useRef<THREE.Vector3 | null>(null);
  const prevTrackFlightIdRef = useRef<string | null>(null);

  // Initialize Three.js Scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020617');
    scene.fog = new THREE.FogExp2('#020617', 0.0045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      500
    );
    camera.position.set(28, 24, 34);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 220;
    controls.minDistance = 1.5;
    controlsRef.current = controls;

    // Minimal ambient + directional light for the tiny aircraft marker
    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0x38bdf8, 0.8);
    dirLight.position.set(20, 40, 20);
    scene.add(dirLight);

    // Groups
    const gridGroup = new THREE.Group();
    scene.add(gridGroup);
    gridGroupRef.current = gridGroup;

    const hardDeckGroup = new THREE.Group();
    scene.add(hardDeckGroup);
    hardDeckGroupRef.current = hardDeckGroup;

    const trackGroup = new THREE.Group();
    scene.add(trackGroup);
    trackGroupRef.current = trackGroup;

    const altTrackGroup = new THREE.Group();
    scene.add(altTrackGroup);
    altTrackGroupRef.current = altTrackGroup;

    // Aircraft marker group
    const acGroup = new THREE.Group();
    const acGeom = createDeltaAircraftGeometry();
    const acMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      side: THREE.DoubleSide,
    });
    const acMesh = new THREE.Mesh(acGeom, acMat);
    acGroup.add(acMesh);

    // Nose Vector (bright green arrow along -Z)
    const noseArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, -0.5),
      2.4,
      0x22c55e,
      0.45,
      0.24
    );
    acGroup.add(noseArrow);

    // Lift Vector (LV) (bright yellow arrow along +Y)
    const liftArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      2.0,
      0xfacc15,
      0.4,
      0.22
    );
    acGroup.add(liftArrow);

    scene.add(acGroup);
    aircraftGroupRef.current = acGroup;

    // Vertical drop line from aircraft to ground
    const dropGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -10, 0),
    ]);
    const dropMat = new THREE.LineBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.45,
    });
    const dropLine = new THREE.Line(dropGeom, dropMat);
    scene.add(dropLine);
    dropLineRef.current = dropLine;

    // Adversary marker (aircraft silhouette + nose direction arrow)
    const advGroup = new THREE.Group();
    const advGeom = createDeltaAircraftGeometry();
    const advMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
    });
    const advMesh = new THREE.Mesh(advGeom, advMat);
    advGroup.add(advMesh);

    const advNoseArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, -0.5),
      2.0,
      0xfb7185,
      0.4,
      0.2
    );
    advGroup.add(advNoseArrow);
    advGroup.scale.setScalar(0.67);
    advGroup.visible = false;
    scene.add(advGroup);
    adversaryMarkerRef.current = advGroup;

    // Resize observer
    const handleResize = () => {
      if (!container || !cameraRef.current || !rendererRef.current) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Build spatial grid + flight trajectory whenever flight or colorMode changes
  useEffect(() => {
    const trackGroup = trackGroupRef.current;
    const gridGroup = gridGroupRef.current;
    if (!trackGroup || !gridGroup) return;

    // Clear previous
    trackGroup.clear();
    gridGroup.clear();

    const pts = flight.points;
    if (pts.length === 0) return;

    // Compute bounding box in scene units
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 0;
    for (const p of pts) {
      const sx = p.x_ft * FT_TO_SCENE;
      const sy = p.y_ft * FT_TO_SCENE;
      const sz = p.z_ft * FT_TO_SCENE;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sz < minZ) minZ = sz;
      if (sz > maxZ) maxZ = sz;
      if (sy > maxY) maxY = sy;
    }

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, flight.category === 'rotary_apache' ? 12 : 35);
    const gridSize = Math.ceil(span * 1.5 / 10) * 10;
    const divisions = flight.category === 'rotary_apache' ? 20 : 24;

    // Ground reference grid
    const grid = new THREE.GridHelper(gridSize, divisions, 0x1e293b, 0x0f172a);
    grid.position.set(cx, 0, cz);
    gridGroup.add(grid);

    // Subtle altitude reference rings/squares at 5k, 10k, 15k, 20k ft (or 1k ft for rotary)
    const altStep = flight.category === 'rotary_apache' ? 1 : 5;
    const maxAltUnits = Math.ceil(maxY / altStep) * altStep;
    for (let a = altStep; a <= maxAltUnits; a += altStep) {
      const half = gridSize * 0.45;
      const ringPts = [
        new THREE.Vector3(cx - half, a, cz - half),
        new THREE.Vector3(cx + half, a, cz - half),
        new THREE.Vector3(cx + half, a, cz + half),
        new THREE.Vector3(cx - half, a, cz + half),
        new THREE.Vector3(cx - half, a, cz - half),
      ];
      const ringGeom = new THREE.BufferGeometry().setFromPoints(ringPts);
      const ringMat = new THREE.LineBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.35,
      });
      gridGroup.add(new THREE.Line(ringGeom, ringMat));
    }

    // Primary trajectory line (color-coded)
    const positions = new Float32Array(pts.length * 3);
    const colors = new Float32Array(pts.length * 3);
    const isRotary = flight.category === 'rotary_apache';

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      positions[i * 3] = p.x_ft * FT_TO_SCENE;
      positions[i * 3 + 1] = p.y_ft * FT_TO_SCENE;
      positions[i * 3 + 2] = p.z_ft * FT_TO_SCENE;

      const c = getColorForPoint(p, colorMode, isRotary);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lineGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      linewidth: 2,
    });
    trackGroup.add(new THREE.Line(lineGeom, lineMat));

    // Adversary trajectory if present
    if (flight.adversaryPoints && flight.adversaryPoints.length > 1) {
      const advVecs = flight.adversaryPoints.map(
        (p) => new THREE.Vector3(p.x_ft * FT_TO_SCENE, p.y_ft * FT_TO_SCENE, p.z_ft * FT_TO_SCENE)
      );
      const advGeom = new THREE.BufferGeometry().setFromPoints(advVecs);
      const advMat = new THREE.LineBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.45,
      });
      trackGroup.add(new THREE.Line(advGeom, advMat));
    }

    // Store center for hard deck sizing
    trackGroup.userData = { cx, cz, gridSize };
  }, [flight, colorMode]);

  // Reset camera when flight changes or resetCameraKey increments
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls || flight.points.length === 0) return;

    const pts = flight.points;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, avgY = 0;
    for (const p of pts) {
      const sx = p.x_ft * FT_TO_SCENE;
      const sz = p.z_ft * FT_TO_SCENE;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sz < minZ) minZ = sz;
      if (sz > maxZ) maxZ = sz;
      avgY += p.y_ft * FT_TO_SCENE;
    }
    avgY /= pts.length;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, flight.category === 'rotary_apache' ? 8 : 25);

    controls.target.set(cx, avgY, cz);
    camera.position.set(cx + span * 0.75, avgY + span * 0.55, cz + span * 0.85);
    controls.update();
    prevTrackTargetRef.current = null;
  }, [flight, resetCameraKey]);

  // Update Hard Deck plane
  useEffect(() => {
    const hdGroup = hardDeckGroupRef.current;
    const trackGroup = trackGroupRef.current;
    if (!hdGroup || !trackGroup) return;

    hdGroup.clear();
    if (!showHardDeck) return;

    const { cx = 0, cz = 0, gridSize = 40 } = trackGroup.userData;
    const y = hardDeckFt * FT_TO_SCENE;
    const size = gridSize * 0.95;

    const planeGeom = new THREE.PlaneGeometry(size, size);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const plane = new THREE.Mesh(planeGeom, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(cx, y, cz);
    hdGroup.add(plane);

    const edges = new THREE.EdgesGeometry(planeGeom);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5 })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(cx, y, cz);
    hdGroup.add(line);
  }, [hardDeckFt, showHardDeck, flight]);

  // Render 3D Alternative Trajectories
  useEffect(() => {
    const altGroup = altTrackGroupRef.current;
    if (!altGroup) return;
    altGroup.clear();

    if (!showAllAlternatives || findings.length === 0) return;

    for (let idx = 0; idx < findings.length; idx++) {
      const finding = findings[idx];
      if (visibleAlternativeIds[finding.id] === false) continue;

      const generated = generateAlternativeTrajectory(flight.points, finding.alternative_maneuver);
      if (generated.points.length < 2) continue;

      const vecs = generated.points.map(
        (p) => new THREE.Vector3(p.x_ft * FT_TO_SCENE, p.y_ft * FT_TO_SCENE, p.z_ft * FT_TO_SCENE)
      );

      const geom = new THREE.BufferGeometry().setFromPoints(vecs);
      const mat = new THREE.LineDashedMaterial({
        color: 0x22d3ee, // glowing cyan
        dashSize: 0.6,
        gapSize: 0.3,
        transparent: true,
        opacity: 0.95,
      });
      const line = new THREE.Line(geom, mat);
      line.computeLineDistances();
      altGroup.add(line);

      // Circled number marker at finding start point + end sphere
      const numSprite = createCircledNumberSprite(idx);
      numSprite.position.copy(vecs[0]);
      altGroup.add(numSprite);

      const endSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x10b981 })
      );
      endSphere.position.copy(vecs[vecs.length - 1]);
      altGroup.add(endSphere);
    }
  }, [flight, findings, visibleAlternativeIds, showAllAlternatives]);

  // Update Aircraft Marker & Adversary Marker at currentTime
  useEffect(() => {
    const acGroup = aircraftGroupRef.current;
    const dropLine = dropLineRef.current;
    const advMarker = adversaryMarkerRef.current;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!acGroup || !dropLine || flight.points.length === 0) return;

    const pt = interpolatePoint(flight.points, currentTime);
    const pos = new THREE.Vector3(
      pt.x_ft * FT_TO_SCENE,
      pt.y_ft * FT_TO_SCENE,
      pt.z_ft * FT_TO_SCENE
    );

    acGroup.position.copy(pos);
    applyAircraftOrientation(acGroup, pt.heading_deg, pt.pitch_deg, pt.bank_deg);

    // Scale aircraft marker appropriately (2/3 of original size)
    const markerScale = flight.category === 'rotary_apache' ? 0.37 : 0.67;
    acGroup.scale.setScalar(markerScale);

    // Update drop line
    const dropPos = dropLine.geometry.attributes.position as THREE.BufferAttribute;
    dropPos.setXYZ(0, pos.x, pos.y, pos.z);
    dropPos.setXYZ(1, pos.x, 0, pos.z);
    dropPos.needsUpdate = true;

    // Update adversary marker & compute midpoint for camera follow
    let advPos: THREE.Vector3 | null = null;
    if (advMarker) {
      if (flight.adversaryPoints && flight.adversaryPoints.length > 0) {
        const advPt = interpolatePoint(flight.adversaryPoints, currentTime);
        advMarker.visible = true;
        advPos = new THREE.Vector3(
          advPt.x_ft * FT_TO_SCENE,
          advPt.y_ft * FT_TO_SCENE,
          advPt.z_ft * FT_TO_SCENE
        );
        advMarker.position.copy(advPos);
        applyAircraftOrientation(advMarker, advPt.heading_deg, advPt.pitch_deg, advPt.bank_deg);
      } else {
        advMarker.visible = false;
      }
    }

    // Follow camera: track midpoint of own-ship and adversary (or own-ship if solo)
    const trackTarget = advPos ? pos.clone().add(advPos).multiplyScalar(0.5) : pos.clone();
    if (followAircraft && controls && camera) {
      const flightChanged = prevTrackFlightIdRef.current !== flight.id;
      if (!prevTrackTargetRef.current || flightChanged) {
        // Snap orbit center to trackTarget while keeping relative viewing offset
        const offset = camera.position.clone().sub(controls.target);
        controls.target.copy(trackTarget);
        camera.position.copy(trackTarget).add(offset);
      } else {
        const delta = trackTarget.clone().sub(prevTrackTargetRef.current);
        controls.target.add(delta);
        camera.position.add(delta);
      }
      controls.update();
      prevTrackTargetRef.current = trackTarget;
      prevTrackFlightIdRef.current = flight.id;
    } else {
      prevTrackTargetRef.current = null;
      prevTrackFlightIdRef.current = flight.id;
    }
  }, [flight, currentTime, followAircraft]);

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-slate-950" />
  );
};
