import { apiFetch } from './client'

/** 분석 상태 (API.md "비동기 작업"): PENDING → RUNNING → DONE, 또는 FAILED */
export type AnalysisStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED'

/** 엔드포인트 판정 */
export type Verdict = 'CACHE' | 'DONT_CACHE' | 'INSUFFICIENT_DATA'

/** 분석을 실행한 시점의 정책 스냅샷 */
export interface PolicySnapshot {
  method: string
  pattern: string
  maxStalenessSec: number | null
  isCustomPattern: boolean
}

/** 실제로 적용된 분석 값 */
export interface AnalysisParams {
  candidateTtlsSec: number[]
  /** 로그 기간이 짧아 뺀 TTL 후보 (기간의 절반을 넘는 값) */
  excludedTtlsSec: number[]
  maxStaleRate: number
  kneeRatio: number
  policies: PolicySnapshot[]
}

export interface AnalysisSummary {
  endpointCount: number
  cacheCount: number
  dontCacheCount: number
  insufficientDataCount: number
  totalRequests: number
  /** 추천대로 캐시했을 때 아끼는 백엔드 응답 시간 합. 로그에 latencyMs가 없으면 0이나 null일 수 있다 */
  expectedSavedBackendMs: number | null
}

/** 4-3 대시보드 표의 한 행 */
export interface EndpointResult {
  id: number
  method: string
  pattern: string
  requestCount: number
  uniqueKeys: number
  writeRatio: number
  avgLatencyMs: number | null
  /** CACHE일 때만 값이 있다 */
  recommendedTtlSec: number | null
  /** CACHE면 추천 TTL의 히트율, DONT_CACHE면 후보 중 가장 높은 히트율. 데이터 부족이면 null일 수 있다 */
  expectedHitRate: number | null
  verdict: Verdict
}

/** 4-3 분석 결과. DONE이 아니면 summary와 endpoints는 null이다 */
export interface Analysis {
  id: number
  uploadId: number
  status: AnalysisStatus
  params: AnalysisParams
  createdAt: string
  finishedAt: string | null
  failureReason: string | null
  summary: AnalysisSummary | null
  endpoints: EndpointResult[] | null
}

export interface AnalysisAccepted {
  id: number
  status: AnalysisStatus
}

export function isAnalysisRunning(status: AnalysisStatus): boolean {
  return status === 'PENDING' || status === 'RUNNING'
}

/** 끝나서 요약과 엔드포인트 결과가 있는 분석 */
export type DoneAnalysis = Analysis & { summary: AnalysisSummary; endpoints: EndpointResult[] }

export function isDone(analysis: Analysis): analysis is DoneAnalysis {
  return analysis.status === 'DONE' && analysis.summary !== null && analysis.endpoints !== null
}

/**
 * 4-1 분석 실행. 본문을 생략해 서버 기본값(TTL 후보 12개, stale 1%, 90% 지점 등)과 프로젝트 정책을 쓴다.
 * 파싱이 끝나지 않은 업로드면 409 UPLOAD_NOT_PARSED
 */
export function runAnalysis(uploadId: number): Promise<AnalysisAccepted> {
  return apiFetch(`/uploads/${uploadId}/analyses`, { method: 'POST' })
}

/** 4-3 분석 결과 (진행 상태 폴링에도 쓴다) */
export function getAnalysis(analysisId: number): Promise<Analysis> {
  return apiFetch(`/analyses/${analysisId}`)
}

/** 4-4 곡선 한 점: TTL 후보 하나의 시뮬레이션 결과 */
export interface CurvePoint {
  ttlSec: number
  hitRate: number
  staleRate: number
  savedBackendMs: number
  peakMemoryBytes: number
}

/** 4-4 엔드포인트 상세 */
export interface EndpointDetail extends EndpointResult {
  medianChangeIntervalSec: number | null
  /** 이 분석에 적용된 허용 staleness (정책 스냅샷 또는 기본값). null이면 제한 없음 */
  maxStalenessSec: number | null
  reason: string
  /** ttlSec 오름차순 */
  points: CurvePoint[]
}

export function getEndpointResult(analysisId: number, resultId: number): Promise<EndpointDetail> {
  return apiFetch(`/analyses/${analysisId}/endpoints/${resultId}`)
}

/** 4-6 AI가 쓴 설명 */
export interface Explanation {
  summary: string
  reasoning: string
  caution: string
  model: string
  createdAt: string
}

export interface ExplanationState {
  /** 서버에 AI 키가 있어 새 설명을 만들 수 있는지 */
  enabled: boolean
  explanation: Explanation | null
}

/** 4-6 만들어 둔 AI 설명. AI를 부르지 않는다 */
export function getExplanation(analysisId: number, resultId: number): Promise<ExplanationState> {
  return apiFetch(`/analyses/${analysisId}/endpoints/${resultId}/explanation`)
}

/** 4-7 AI 설명 만들기. 이미 있으면 저장된 설명을 받는다 */
export function createExplanation(analysisId: number, resultId: number): Promise<ExplanationState> {
  return apiFetch(`/analyses/${analysisId}/endpoints/${resultId}/explanation`, { method: 'POST' })
}

export type ExportFormat = 'yaml' | 'json'
/** CACHE: 추천만, ALL: 캐시하지 않을 엔드포인트도 사유와 함께 */
export type ExportVerdict = 'CACHE' | 'ALL'

/** 4-5 추천 설정 내보내기. 받은 글을 그대로 보여 주고 내려받는다 */
export function exportAnalysis(analysisId: number, format: ExportFormat, verdict: ExportVerdict): Promise<string> {
  return apiFetch(`/analyses/${analysisId}/export?format=${format}&verdict=${verdict}`, { responseType: 'text' })
}
