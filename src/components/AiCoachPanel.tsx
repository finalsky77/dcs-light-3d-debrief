import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { summarizeApacheFlight } from '../analyzer/apacheSummarizer';
import { summarizeFixedWingFlight } from '../analyzer/fixedWingSummarizer';
import { APACHE_RUBRIC_PROMPT } from '../prompts/apacheRubric';
import { FIXED_WING_RUBRIC_PROMPT } from '../prompts/fixedWingRubric';
import type { AiDebriefResponse, FlightLog } from '../types/flight';
import { generateAlternativeTrajectory } from '../viewer/alternativeTrajectory';

interface AiCoachPanelProps {
  flight: FlightLog;
  hardDeckFt: number;
  debrief: AiDebriefResponse | null;
  onApplyDebrief: (res: AiDebriefResponse) => void;
  onJumpToTime: (tSec: number) => void;
  visibleAlternativeIds: Record<string, boolean>;
  onToggleAlternative: (findingId: string) => void;
  showAllAlternatives: boolean;
  onToggleShowAllAlternatives: () => void;
}

function stripMarkdownFences(raw: string): string {
  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

const CIRCLED_NUMBERS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
function getCircledNumber(index: number): string {
  return CIRCLED_NUMBERS[index] ?? `(${index + 1})`;
}

const SEVERITY_STYLES: Record<string, string> = {
  high: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
};

const SEVERITY_LABELS: Record<string, string> = {
  high: '중요',
  medium: '주의',
  low: '참고',
};

const CATEGORY_LABELS: Record<string, string> = {
  energy_management: '속도·고도(에너지) 관리',
  flow_merge: '선회 방향 및 조우(1C/2C·머지)',
  pursuit_overshoot: '추격 각도 및 추월(오버슈트) 주의',
  defensive_deck_weapons: '방어 기동 및 안전 고도(덱)',
  masking_unmasking: '지형 은폐 및 노출 관리',
  low_alt_safety: '저고도 안전 여유',
  engagement_egress: '사격 및 전장 이탈 경로',
  sa_adaptation: '상황 파악 및 위협 대응',
};

const MANEUVER_TYPE_LABELS: Record<string, string> = {
  maintain_rate_2c: '2서클 선회율 유지',
  lag_pursuit_energy_save: '랙 추격 전환 (에너지 보존)',
  high_yo_yo: '하이 요요 (상승 감속·각도 확보)',
  low_yo_yo: '로우 요요 (강하 가속·거리 단축)',
  radius_defense_2c: '2서클 반경 방어 선회',
  deck_transition_safe: '안전 고도(덱) 위로 회복 전환',
  break_and_redefine: '급선회 후 방어 재정비',
  mask_and_reposition: '지형 재은폐 및 위치 이동',
  egress_lateral_low: '저고도 측방 이탈',
  altitude_speed_stabilize: '고도·속도 안정화',
  pop_up_break_off: '팝업 사격 후 즉시 이탈',
  terrain_contour_shift: '지형 굴곡 따라 경로 변경',
};

export const AiCoachPanel: React.FC<AiCoachPanelProps> = ({
  flight,
  hardDeckFt,
  debrief,
  onApplyDebrief,
  onJumpToTime,
  visibleAlternativeIds,
  onToggleAlternative,
  showAllAlternatives,
  onToggleShowAllAlternatives,
}) => {
  const [copied, setCopied] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [showWorkflow, setShowWorkflow] = useState(false);
  const [showApiSettings, setShowApiSettings] = useState(false);

  const [apiEndpoint, setApiEndpoint] = useState(
    () => localStorage.getItem('dcs_ai_endpoint') || 'https://api.openai.com/v1/chat/completions'
  );
  const [apiModel, setApiModel] = useState(
    () => localStorage.getItem('dcs_ai_model') || 'gpt-4o-mini'
  );
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('dcs_ai_key') || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const summaryJson = useMemo(() => {
    const summary =
      flight.category === 'rotary_apache'
        ? summarizeApacheFlight(flight)
        : summarizeFixedWingFlight(flight, hardDeckFt);
    return JSON.stringify(summary, null, 2);
  }, [flight, hardDeckFt]);

  const systemPrompt =
    flight.category === 'rotary_apache' ? APACHE_RUBRIC_PROMPT : FIXED_WING_RUBRIC_PROMPT;

  const handleCopyPromptAndSummary = async () => {
    const payload = `${systemPrompt}\n\n[FLIGHT SUMMARY JSON]\n${summaryJson}`;
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleApplyPastedJson = () => {
    setParseError(null);
    try {
      const cleaned = stripMarkdownFences(jsonInput);
      const parsed = JSON.parse(cleaned) as AiDebriefResponse;
      if (!parsed || !Array.isArray(parsed.findings)) {
        throw new Error('JSON에 findings 배열이 없습니다.');
      }
      onApplyDebrief(parsed);
      setJsonInput('');
      setShowWorkflow(false);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'JSON 파싱에 실패했습니다.');
    }
  };

  const handleApiAnalyze = async () => {
    if (!apiKey.trim()) {
      setParseError('API 키를 먼저 입력하세요.');
      return;
    }
    setParseError(null);
    setIsAnalyzing(true);
    localStorage.setItem('dcs_ai_endpoint', apiEndpoint);
    localStorage.setItem('dcs_ai_model', apiModel);
    localStorage.setItem('dcs_ai_key', apiKey);

    try {
      const resp = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: apiModel,
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `[FLIGHT SUMMARY JSON]\n${summaryJson}` },
          ],
        }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`API 오류 (${resp.status}): ${text.slice(0, 140)}`);
      }
      const data = await resp.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('API 응답에서 텍스트를 찾을 수 없습니다.');
      }
      const parsed = JSON.parse(stripMarkdownFences(content)) as AiDebriefResponse;
      onApplyDebrief(parsed);
      setShowWorkflow(false);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'AI API 호출에 실패했습니다.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800/80 bg-slate-900/95 text-slate-100">
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400" />
          <h2 className="text-base font-semibold tracking-wide text-slate-100">
            AI 비행 교관 디브리프
          </h2>
        </div>
        <button
          onClick={onToggleShowAllAlternatives}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
            showAllAlternatives
              ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
              : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title="3D 대안 기동 궤적 전체 표시/숨김"
        >
          {showAllAlternatives ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          3D 대안 궤적
        </button>
      </div>

      {/* Free-Web-AI & API Workflow Accordion */}
      <div className="border-b border-slate-800 bg-slate-950/50 px-4 py-2.5">
        <button
          onClick={() => setShowWorkflow((v) => !v)}
          className="flex w-full items-center justify-between text-left text-sm font-medium text-cyan-300 hover:text-cyan-200"
        >
          <span className="flex items-center gap-1.5">
            <Wand2 className="h-3.5 w-3.5" />
            무료 웹 AI 분석 / JSON 적용 / API 설정
          </span>
          {showWorkflow ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showWorkflow && (
          <div className="mt-3 space-y-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>원본 {flight.points.length}개 포인트 → 압축 요약 ({summaryJson.length} chars)</span>
              </div>
              <button
                onClick={handleCopyPromptAndSummary}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-cyan-600 px-3 py-1.5 font-medium text-white transition hover:bg-cyan-500"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '프롬프트 + 비행 요약 복사됨!' : 'AI 분석용 프롬프트 + 비행 요약 복사'}
              </button>
              <p className="mt-1.5 text-[11px] text-slate-400">
                ChatGPT, Gemini, Claude 웹 채팅에 붙여넣고 반환된 JSON을 아래에 입력하세요.
              </p>
            </div>

            <div className="space-y-1.5">
              <textarea
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                rows={4}
                placeholder='AI가 반환한 JSON을 여기에 붙여넣으세요 (```json 코드블록 자동 제거)'
                className="w-full rounded-md border border-slate-700 bg-slate-950 p-2 font-mono text-[11px] text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <button
                onClick={handleApplyPastedJson}
                disabled={!jsonInput.trim()}
                className="w-full rounded-md border border-emerald-500/40 bg-emerald-500/20 px-3 py-1.5 font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-40"
              >
                AI JSON 응답 적용 및 3D 궤적 생성
              </button>
            </div>

            {/* Optional OpenAI-Compatible API */}
            <div className="border-t border-slate-800 pt-2">
              <button
                onClick={() => setShowApiSettings((v) => !v)}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
              >
                <KeyRound className="h-3 w-3" />
                {showApiSettings ? 'API 연동 설정 닫기' : '선택적 OpenAI 호환 API 1-클릭 연동'}
              </button>
              {showApiSettings && (
                <div className="mt-2 space-y-2 rounded-md border border-slate-800 bg-slate-950/80 p-2">
                  <input
                    type="text"
                    value={apiEndpoint}
                    onChange={(e) => setApiEndpoint(e.target.value)}
                    placeholder="Endpoint URL"
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={apiModel}
                      onChange={(e) => setApiModel(e.target.value)}
                      placeholder="Model (e.g. gpt-4o-mini)"
                      className="w-1/2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                    />
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="API Key"
                      className="w-1/2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                    />
                  </div>
                  <button
                    onClick={handleApiAnalyze}
                    disabled={isAnalyzing}
                    className="w-full rounded bg-indigo-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {isAnalyzing ? '분석 중...' : 'API로 1-클릭 AI 분석 실행'}
                  </button>
                </div>
              )}
            </div>

            {parseError && (
              <div className="rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] text-rose-300">
                {parseError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Debrief Content */}
      <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
        {!debrief ? (
          <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
            아직 적용된 AI 디브리프가 없습니다. 상단의 &ldquo;무료 웹 AI 분석&rdquo;을 열어 요약을 복사하고
            결과 JSON을 붙여넣으세요.
          </div>
        ) : (
          <>
            {/* Overall Verdict */}
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/25 p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-cyan-400">
                  교관 총평 ({debrief.aircraft})
                </span>
                <span className="text-xs text-slate-400">
                  지적 사항 {debrief.findings.length}건
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-100">{debrief.overall_verdict}</p>
            </div>

            {/* Findings Cards */}
            {debrief.findings.map((finding, idx) => {
              const numBadge = getCircledNumber(idx);
              const isVisible = visibleAlternativeIds[finding.id] !== false;
              const altGen = generateAlternativeTrajectory(
                flight.points,
                finding.alternative_maneuver
              );
              const m = altGen.metrics;

              return (
                <div
                  key={finding.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-slate-700"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-yellow-400 text-xs font-extrabold text-slate-950"
                        title={`3D 궤적 ${numBadge} 지점`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-bold ${
                          SEVERITY_STYLES[finding.severity] || SEVERITY_STYLES.medium
                        }`}
                      >
                        {SEVERITY_LABELS[finding.severity] || finding.severity}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                        {CATEGORY_LABELS[finding.category] || finding.category}
                      </span>
                    </div>

                    <button
                      onClick={() => onJumpToTime(finding.start_sec)}
                      className="flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-mono text-xs text-cyan-300 transition hover:bg-cyan-500/20"
                      title={`${numBadge} 시점으로 이동`}
                    >
                      <Play className="h-3 w-3" />
                      {numBadge} {finding.start_sec}초~{finding.end_sec}초
                    </button>
                  </div>

                  <h3 className="mb-2 text-sm font-semibold leading-snug text-slate-100">
                    {numBadge} {finding.title}
                  </h3>
                  <p className="mb-3 text-sm leading-relaxed text-slate-300">
                    <span className="mr-1 font-bold text-yellow-400">{numBadge}</span>
                    {finding.pilot_debrief}
                  </p>

                  {/* Alternative Maneuver Box */}
                  <div className="rounded-md border border-cyan-500/25 bg-slate-900/90 p-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-cyan-400">
                        {numBadge} 추천 기동: {MANEUVER_TYPE_LABELS[finding.alternative_maneuver.type] || finding.alternative_maneuver.type}
                      </span>
                      <button
                        onClick={() => onToggleAlternative(finding.id)}
                        className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-xs font-medium transition ${
                          isVisible
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isVisible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                        {isVisible ? '3D 표시 중' : '숨김'}
                      </button>
                    </div>
                    <p className="mb-2.5 text-xs leading-relaxed text-emerald-300">
                      {finding.alternative_maneuver.rationale_short}
                    </p>

                    {/* Side-by-side Actual vs Recommended Metrics */}
                    <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-2.5 text-xs">
                      <div className="rounded bg-slate-950/80 p-2">
                        <div className="text-slate-400">종료 속도</div>
                        <div className="mt-0.5 font-mono">
                          <span className="text-rose-400">{m.actualEndIasKts}</span>
                          <span className="mx-1 text-slate-600">→</span>
                          <span className="text-emerald-400">{m.recommendedEndIasKts} kt</span>
                        </div>
                      </div>
                      <div className="rounded bg-slate-950/80 p-2">
                        <div className="text-slate-400">종료 고도</div>
                        <div className="mt-0.5 font-mono">
                          <span className="text-rose-400">{m.actualEndAltFt}</span>
                          <span className="mx-1 text-slate-600">→</span>
                          <span className="text-emerald-400">{m.recommendedEndAltFt} ft</span>
                        </div>
                      </div>
                      <div className="rounded bg-slate-950/80 p-2">
                        <div className="text-slate-400">최저 고도</div>
                        <div className="mt-0.5 font-mono">
                          <span className="text-rose-400">{m.actualMinAltFt}</span>
                          <span className="mx-1 text-slate-600">→</span>
                          <span className="text-emerald-400">{m.recommendedMinAltFt} ft</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );
};
