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

const SEVERITY_STYLES: Record<string, string> = {
  high: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
};

const CATEGORY_LABELS: Record<string, string> = {
  energy_management: '에너지 관리',
  flow_merge: '1C/2C 플로우 & 머지',
  pursuit_overshoot: '추격 곡선 & 오버슈트',
  defensive_deck_weapons: '방어/덱 마진 & 무장',
  masking_unmasking: '은엄폐 & 노출 관리',
  low_alt_safety: '저고도 안전 마진',
  engagement_egress: '교전 & 이탈 동선',
  sa_adaptation: '상황인식 & 위협 대응',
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
          <h2 className="text-sm font-semibold tracking-wide text-slate-100">
            AI 비행 교관 디브리프
          </h2>
        </div>
        <button
          onClick={onToggleShowAllAlternatives}
          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition ${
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
          className="flex w-full items-center justify-between text-left text-xs font-medium text-cyan-300 hover:text-cyan-200"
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
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!debrief ? (
          <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
            아직 적용된 AI 디브리프가 없습니다. 상단의 &ldquo;무료 웹 AI 분석&rdquo;을 열어 요약을 복사하고
            결과 JSON을 붙여넣으세요.
          </div>
        ) : (
          <>
            {/* Overall Verdict */}
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/25 p-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  교관 총평 ({debrief.aircraft})
                </span>
                <span className="text-[11px] text-slate-400">
                  지적 사항 {debrief.findings.length}건
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{debrief.overall_verdict}</p>
            </div>

            {/* Findings Cards */}
            {debrief.findings.map((finding) => {
              const isVisible = visibleAlternativeIds[finding.id] !== false;
              const altGen = generateAlternativeTrajectory(
                flight.points,
                finding.alternative_maneuver
              );
              const m = altGen.metrics;

              return (
                <div
                  key={finding.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 transition hover:border-slate-700"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          SEVERITY_STYLES[finding.severity] || SEVERITY_STYLES.medium
                        }`}
                      >
                        {finding.severity}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {CATEGORY_LABELS[finding.category] || finding.category}
                      </span>
                    </div>

                    <button
                      onClick={() => onJumpToTime(finding.start_sec)}
                      className="flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300 transition hover:bg-cyan-500/20"
                      title="해당 시점으로 이동"
                    >
                      <Play className="h-2.5 w-2.5" />
                      {finding.start_sec}s–{finding.end_sec}s
                    </button>
                  </div>

                  <h3 className="mb-1.5 text-xs font-semibold text-slate-100">{finding.title}</h3>
                  <p className="mb-3 text-xs leading-relaxed text-slate-300">
                    {finding.pilot_debrief}
                  </p>

                  {/* Alternative Maneuver Box */}
                  <div className="rounded-md border border-cyan-500/25 bg-slate-900/90 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-cyan-400">
                        ALT: {finding.alternative_maneuver.type}
                      </span>
                      <button
                        onClick={() => onToggleAlternative(finding.id)}
                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                          isVisible
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isVisible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        {isVisible ? '3D 표시 중' : '숨김'}
                      </button>
                    </div>
                    <p className="mb-2 text-[11px] text-emerald-300">
                      {finding.alternative_maneuver.rationale_short}
                    </p>

                    {/* Side-by-side Actual vs Recommended Metrics */}
                    <div className="grid grid-cols-3 gap-1.5 border-t border-slate-800 pt-2 text-[10px]">
                      <div className="rounded bg-slate-950/80 p-1.5">
                        <div className="text-slate-500">종료 속도</div>
                        <div className="font-mono">
                          <span className="text-rose-400">{m.actualEndIasKts}</span>
                          <span className="mx-1 text-slate-600">→</span>
                          <span className="text-emerald-400">{m.recommendedEndIasKts} kt</span>
                        </div>
                      </div>
                      <div className="rounded bg-slate-950/80 p-1.5">
                        <div className="text-slate-500">종료 고도</div>
                        <div className="font-mono">
                          <span className="text-rose-400">{m.actualEndAltFt}</span>
                          <span className="mx-1 text-slate-600">→</span>
                          <span className="text-emerald-400">{m.recommendedEndAltFt} ft</span>
                        </div>
                      </div>
                      <div className="rounded bg-slate-950/80 p-1.5">
                        <div className="text-slate-500">최저 고도</div>
                        <div className="font-mono">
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
