import type { Analysis, CurvePoint, EndpointDetail, EndpointResult, Verdict } from '../api/analyses'

/**
 * 분석 API(B9~B11)가 생기기 전에 화면을 만들고 시험하려고 API.md 4-1~4-5 형식대로 지어낸 값.
 * 테스트와 개발용 목(npm run dev:mock)이 함께 쓴다.
 *
 * 로그 기간은 10시간이라 그 절반(5시간)을 넘는 TTL 후보 6시간·1일은 빠지고, 남은 10개로 계산했다고 본다.
 * 곡선과 판정, 근거 문장은 설계 문서 5장의 추천 규칙(허용 staleness 이하이고 오래된 응답 1% 이하인 후보 중,
 * 그 후보들의 최대 히트율의 90%에 처음 닿는 가장 짧은 TTL)과 백엔드 TtlRecommender의 문장 형식을 따른다 (recommend.test.ts가 확인한다).
 */
export const CANDIDATE_TTLS = [1, 5, 10, 30, 60, 120, 300, 600, 1800, 3600]
export const EXCLUDED_TTLS = [21600, 86400]

interface MockEndpoint {
  id: number
  method: string
  pattern: string
  requestCount: number
  uniqueKeys: number
  writeRatio: number
  avgLatencyMs: number | null
  verdict: Verdict
  /** 이 분석에 적용된 허용 staleness (정책 스냅샷 또는 기본값) */
  maxStalenessSec: number | null
  medianChangeIntervalSec: number | null
  /** 서버가 정한 추천 TTL과 근거 (CACHE만 추천 TTL이 있다) */
  recommendedTtlSec: number | null
  expectedHitRate: number | null
  reason: string
  hit: readonly number[]
  stale: readonly number[]
}

const AVG_RESPONSE_BYTES = 1800
const NO_STALE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const EXCLUDED_NOTE = ' · 로그 기간이 짧아 21600초, 86400초 후보 제외'

export const MOCK_ENDPOINTS: readonly MockEndpoint[] = [
  {
    // 상품 상세: 자주 읽히고 가끔 바뀐다. 소개 화면 예시와 같은 곡선
    id: 31,
    method: 'GET',
    pattern: '/products/:id',
    requestCount: 210000,
    uniqueKeys: 5400,
    writeRatio: 0.02,
    avgLatencyMs: 48.2,
    verdict: 'CACHE',
    maxStalenessSec: null,
    medianChangeIntervalSec: 640,
    recommendedTtlSec: 60,
    expectedHitRate: 0.74,
    reason: `TTL 60초에서 최대 히트율 77%의 90%에 도달 (예상 히트율 74%, stale 0.3%)${EXCLUDED_NOTE}`,
    hit: [4, 15, 27, 55, 74, 77, 79, 80, 81, 81],
    stale: [0, 0, 0, 0.1, 0.3, 0.6, 1.4, 2.8, 5.1, 7.9],
  },
  {
    // 상품 목록: 새 상품이 자주 붙어 1분부터 오래된 응답이 1%를 넘는다
    id: 33,
    method: 'GET',
    pattern: '/products',
    requestCount: 64000,
    uniqueKeys: 320,
    writeRatio: 0.04,
    avgLatencyMs: 112.5,
    verdict: 'CACHE',
    maxStalenessSec: null,
    medianChangeIntervalSec: 95,
    recommendedTtlSec: 30,
    expectedHitRate: 0.68,
    reason: `TTL 30초에서 최대 히트율 68%의 90%에 도달 (예상 히트율 68%, stale 0.6%)${EXCLUDED_NOTE}`,
    hit: [5, 22, 38, 68, 71, 73, 74, 74, 74, 74],
    stale: [0, 0.1, 0.2, 0.6, 1.2, 2.3, 4.8, 7.5, 11, 14],
  },
  {
    // 카테고리: 거의 바뀌지 않는다. 정책에 허용 staleness 10분을 걸어 두어 30분·1시간 후보는 빠진다
    id: 34,
    method: 'GET',
    pattern: '/categories',
    requestCount: 31000,
    uniqueKeys: 12,
    writeRatio: 0.001,
    avgLatencyMs: 35,
    verdict: 'CACHE',
    maxStalenessSec: 600,
    medianChangeIntervalSec: 52000,
    recommendedTtlSec: 300,
    expectedHitRate: 0.88,
    reason: `TTL 300초에서 최대 히트율 96%의 90%에 도달 (예상 히트율 88%, stale 0%)${EXCLUDED_NOTE}`,
    hit: [8, 25, 38, 58, 70, 79, 88, 96, 98, 99],
    stale: NO_STALE,
  },
  {
    // 장바구니: 사용자마다 달라 같은 요청이 거의 다시 오지 않고, 쓰기가 잦다
    id: 32,
    method: 'GET',
    pattern: '/users/:id/cart',
    requestCount: 18000,
    uniqueKeys: 9100,
    writeRatio: 0.35,
    avgLatencyMs: 21.4,
    verdict: 'DONT_CACHE',
    maxStalenessSec: null,
    medianChangeIntervalSec: 40,
    recommendedTtlSec: null,
    expectedHitRate: 0.01,
    reason: `최대 히트율 1%로 기준 10% 미만, 쓰기 비율 35%${EXCLUDED_NOTE}`,
    hit: [0, 0, 1, 2, 3, 4, 5, 6, 6, 6],
    stale: [0, 0.4, 0.9, 2.1, 3.5, 5.2, 8, 11, 15, 18],
  },
  {
    // 주문 상세: 한 번 보고 다시 보지 않는다
    id: 35,
    method: 'GET',
    pattern: '/orders/:id',
    requestCount: 9000,
    uniqueKeys: 8700,
    writeRatio: 0.12,
    avgLatencyMs: 64,
    verdict: 'DONT_CACHE',
    maxStalenessSec: null,
    medianChangeIntervalSec: 300,
    recommendedTtlSec: null,
    expectedHitRate: 0.02,
    reason: `최대 히트율 2%로 기준 10% 미만, 쓰기 비율 12%${EXCLUDED_NOTE}`,
    hit: [0, 0, 0, 1, 1, 2, 2, 3, 3, 3],
    stale: [0, 0, 0, 0.2, 0.4, 0.6, 0.9, 1.3, 2, 2.6],
  },
  {
    // 배너: 요청이 드물어 TTL이 길어야 히트율이 오른다
    id: 36,
    method: 'GET',
    pattern: '/banners',
    requestCount: 4200,
    uniqueKeys: 3,
    writeRatio: 0,
    avgLatencyMs: null,
    verdict: 'CACHE',
    maxStalenessSec: null,
    medianChangeIntervalSec: null,
    recommendedTtlSec: 3600,
    expectedHitRate: 0.99,
    reason: `TTL 3600초에서 최대 히트율 99%의 90%에 도달 (예상 히트율 99%, stale 0%)${EXCLUDED_NOTE}`,
    hit: [1, 4, 8, 18, 30, 45, 62, 74, 88, 99],
    stale: NO_STALE,
  },
  {
    // 검색: 요청이 기준(100건)보다 적다. 곡선은 계산하지 않았다
    id: 37,
    method: 'GET',
    pattern: '/search',
    requestCount: 80,
    uniqueKeys: 74,
    writeRatio: 0,
    avgLatencyMs: 230,
    verdict: 'INSUFFICIENT_DATA',
    maxStalenessSec: null,
    medianChangeIntervalSec: null,
    recommendedTtlSec: null,
    expectedHitRate: null,
    reason: `요청 80건으로 기준 100건보다 적음${EXCLUDED_NOTE}`,
    hit: [],
    stale: [],
  },
]

/** 곡선 점: 아끼는 시간 = 요청 수 × 히트율 × 평균 응답 시간, 메모리 = 살아 있는 키 수 × 평균 응답 크기 */
export function pointsOf(endpoint: MockEndpoint): CurvePoint[] {
  return endpoint.hit.map((hit, i) => {
    const ttlSec = CANDIDATE_TTLS[i]
    const alive = Math.min(endpoint.uniqueKeys, Math.ceil(endpoint.uniqueKeys * (1 - Math.exp(-ttlSec / 900))))
    return {
      ttlSec,
      hitRate: hit / 100,
      staleRate: endpoint.stale[i] / 100,
      savedBackendMs: Math.round(endpoint.requestCount * (hit / 100) * (endpoint.avgLatencyMs ?? 0)),
      peakMemoryBytes: alive * AVG_RESPONSE_BYTES,
    }
  })
}

function rowOf(endpoint: MockEndpoint): EndpointResult {
  return {
    id: endpoint.id,
    method: endpoint.method,
    pattern: endpoint.pattern,
    requestCount: endpoint.requestCount,
    uniqueKeys: endpoint.uniqueKeys,
    writeRatio: endpoint.writeRatio,
    avgLatencyMs: endpoint.avgLatencyMs,
    recommendedTtlSec: endpoint.recommendedTtlSec,
    expectedHitRate: endpoint.expectedHitRate,
    verdict: endpoint.verdict,
  }
}

const count = (verdict: Verdict) => MOCK_ENDPOINTS.filter((endpoint) => endpoint.verdict === verdict).length

/** 4-3 응답 (요청 수 내림차순) */
export function doneAnalysis(id = 7, uploadId = 12): Analysis {
  const endpoints = [...MOCK_ENDPOINTS].sort((a, b) => b.requestCount - a.requestCount)
  return {
    id,
    uploadId,
    status: 'DONE',
    params: {
      candidateTtlsSec: CANDIDATE_TTLS,
      excludedTtlsSec: EXCLUDED_TTLS,
      maxStaleRate: 0.01,
      kneeRatio: 0.9,
      policies: [{ method: 'GET', pattern: '/categories', maxStalenessSec: 600, isCustomPattern: false }],
    },
    createdAt: '2026-11-23T10:05:00.000Z',
    finishedAt: '2026-11-23T10:05:04.210Z',
    failureReason: null,
    summary: {
      endpointCount: endpoints.length,
      cacheCount: count('CACHE'),
      dontCacheCount: count('DONT_CACHE'),
      insufficientDataCount: count('INSUFFICIENT_DATA'),
      totalRequests: endpoints.reduce((sum, endpoint) => sum + endpoint.requestCount, 0),
      expectedSavedBackendMs: endpoints
        .filter((endpoint) => endpoint.verdict === 'CACHE')
        .reduce(
          (sum, endpoint) =>
            sum + Math.round(endpoint.requestCount * (endpoint.expectedHitRate ?? 0) * (endpoint.avgLatencyMs ?? 0)),
          0,
        ),
    },
    endpoints: endpoints.map(rowOf),
  }
}

/** 아직 끝나지 않았거나 실패한 분석: summary와 endpoints가 null이다 */
export function unfinishedAnalysis(
  status: 'PENDING' | 'RUNNING' | 'FAILED',
  id = 7,
  uploadId = 12,
  failureReason: string | null = null,
): Analysis {
  const done = doneAnalysis(id, uploadId)
  return {
    ...done,
    status,
    finishedAt: status === 'FAILED' ? '2026-11-23T10:05:02.000Z' : null,
    failureReason: status === 'FAILED' ? (failureReason ?? '서버가 다시 시작되어 분석이 중단되었습니다.') : null,
    summary: null,
    endpoints: null,
  }
}

export function findMockEndpoint(resultId: number): MockEndpoint | undefined {
  return MOCK_ENDPOINTS.find((endpoint) => endpoint.id === resultId)
}

/** 4-4 응답 */
export function endpointDetail(resultId: number): EndpointDetail | undefined {
  const endpoint = findMockEndpoint(resultId)
  if (!endpoint) return undefined
  return {
    ...rowOf(endpoint),
    medianChangeIntervalSec: endpoint.medianChangeIntervalSec,
    maxStalenessSec: endpoint.maxStalenessSec,
    reason: endpoint.reason,
    points: pointsOf(endpoint),
  }
}

/** 4-5 응답: 추천 설정 글 */
export function exportText(analysis: Analysis, format: 'yaml' | 'json', verdict: 'CACHE' | 'ALL'): string {
  const rows = analysis.endpoints ?? []
  const nameOf = (row: EndpointResult) => `${row.method} ${row.pattern}`
  const percent = (rate: number | null) => `${Math.round((rate ?? 0) * 100)}%`
  const reasonOf = (row: EndpointResult) =>
    row.verdict === 'DONT_CACHE'
      ? `최대 히트율 ${percent(row.expectedHitRate)}, 쓰기 비율 ${percent(row.writeRatio)}`
      : `요청 ${row.requestCount}건`
  const cached = rows.filter((row) => row.verdict === 'CACHE')
  const others = verdict === 'ALL' ? rows.filter((row) => row.verdict !== 'CACHE') : []

  if (format === 'json') {
    const ttl = Object.fromEntries([
      ...cached.map((row) => [nameOf(row), row.recommendedTtlSec]),
      ...others.map((row) => [nameOf(row), null]),
    ])
    const reasons = Object.fromEntries(others.map((row) => [nameOf(row), `${row.verdict} (${reasonOf(row)})`]))
    return `${JSON.stringify({ cache: { ttl }, ...(verdict === 'ALL' ? { _reasons: reasons } : {}) }, null, 2)}\n`
  }
  return [
    `# TTL Advisor analysis #${analysis.id} (upload #${analysis.uploadId})`,
    'cache:',
    '  ttl:',
    ...cached.map((row) => `    ${JSON.stringify(nameOf(row))}: ${row.recommendedTtlSec}`),
    ...others.map((row) => `    # ${JSON.stringify(nameOf(row))}: ${row.verdict} (${reasonOf(row)})`),
    '',
  ].join('\n')
}
