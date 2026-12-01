import { describe, expect, it } from 'vitest'
import type { CurvePoint } from '../../api/analyses'
import { endpointDetail, EXCLUDED_TTLS, MOCK_ENDPOINTS } from '../../mocks/analysisData'
import { recommend } from './recommend'

const TTLS = [1, 5, 10, 30, 60, 120, 300, 600, 1800, 3600]
const curve = (hit: number[], stale: number[] = [], ttls = TTLS): CurvePoint[] =>
  hit.map((h, i) => ({
    ttlSec: ttls[i],
    hitRate: h / 100,
    staleRate: (stale[i] ?? 0) / 100,
    savedBackendMs: 0,
    peakMemoryBytes: 0,
  }))

const product = curve([4, 15, 27, 55, 74, 77, 79, 80, 81, 81], [0, 0, 0, 0.1, 0.3, 0.6, 1.4, 2.8, 5.1, 7.9])
const run = (points: CurvePoint[], over: Partial<Parameters<typeof recommend>[0]> = {}) =>
  recommend({ requestCount: 1000, writeRatio: 0.02, maxStalenessSec: null, points, ...over })

describe('추천 재계산', () => {
  it('거른 후보 안의 최대 히트율의 90%에 처음 닿는 가장 짧은 TTL을 고른다', () => {
    expect(run(product)).toEqual({
      verdict: 'CACHE',
      ttlSec: 60,
      expectedHitRate: 0.74,
      reason: 'TTL 60초에서 최대 히트율 77%의 90%에 도달 (예상 히트율 74%, stale 0.3%)',
    })
  })

  it('허용 staleness보다 긴 TTL은 빼고, 남는 후보가 없으면 캐시 비추천이다', () => {
    expect(run(product, { maxStalenessSec: 30 }).ttlSec).toBe(30)
    const none = run(curve([50, 60], [], [5, 10]), { maxStalenessSec: 2 })
    expect(none).toMatchObject({ verdict: 'DONT_CACHE', expectedHitRate: null })
    expect(none.reason).toBe('허용 staleness 2초 이하인 TTL 후보가 없음')
  })

  it('모든 후보의 stale 비율이 상한을 넘으면 캐시 비추천이다', () => {
    expect(run(curve([50, 60], [2, 3])).reason).toBe('모든 TTL 후보에서 stale 비율이 1%를 넘음 (가장 낮은 값 2%)')
  })

  it('거른 후보의 최대 히트율이 10% 미만이면 캐시 비추천이고 그 최댓값을 남긴다', () => {
    // stale 때문에 빠진 긴 TTL의 높은 히트율은 보지 않는다
    expect(run(curve([2, 8, 50], [0, 0, 5]), { writeRatio: 0.35 })).toMatchObject({
      verdict: 'DONT_CACHE',
      expectedHitRate: 0.08,
      reason: '최대 히트율 8%로 기준 10% 미만, 쓰기 비율 35%',
    })
  })

  it('경계: 정확히 90%, stale 1%, 히트율 10%는 통과한다', () => {
    expect(run(curve([81, 90], [1, 1])).ttlSec).toBe(TTLS[0])
    expect(run(curve([10])).verdict).toBe('CACHE')
  })

  it('요청이 기준보다 적거나 후보가 없으면 데이터 부족이다', () => {
    expect(run(product, { requestCount: 99 }).reason).toBe('요청 99건으로 기준 100건보다 적음')
    expect(run([], { excludedTtlsSec: [1, 5] }).reason).toBe('로그 기간이 짧아 평가할 TTL 후보가 없음 (제외: 1초, 5초)')
  })

  it.each(MOCK_ENDPOINTS.map((endpoint) => endpoint.id))('목 엔드포인트 %i의 서버 판정과 근거가 규칙과 같다', (id) => {
    const detail = endpointDetail(id)!
    expect(run(detail.points, { ...detail, excludedTtlsSec: EXCLUDED_TTLS })).toEqual({
      verdict: detail.verdict,
      ttlSec: detail.recommendedTtlSec,
      expectedHitRate: detail.expectedHitRate,
      reason: detail.reason,
    })
  })
})
