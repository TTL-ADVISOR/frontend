import type { CurvePoint, Verdict } from '../../api/analyses'

/**
 * 추천 규칙 (backend/docs/DESIGN.md 5장, 백엔드 TtlRecommender와 같다).
 * 허용 staleness 슬라이더로 받아 둔 곡선 점에서 판정을 다시 계산하는 데 쓴다 (서버를 다시 부르지 않는다).
 */
export interface RecommendParams {
  maxStaleRate: number
  kneeRatio: number
  minRequestCount: number
  minHitRate: number
}

/** 4-3 응답은 앞의 두 값만 알려 줘서 나머지는 서버 기본값(API.md 4-1)을 쓴다 */
export const DEFAULT_PARAMS: RecommendParams = {
  maxStaleRate: 0.01,
  kneeRatio: 0.9,
  minRequestCount: 100,
  minHitRate: 0.1,
}

/** 부동소수 비교 오차 (0.9 × 0.9가 0.81보다 아주 조금 커지는 경우) */
const EPSILON = 1e-9

export interface Recommendation {
  verdict: Verdict
  ttlSec: number | null
  /** CACHE면 추천 TTL의 히트율, 히트율 때문에 DONT_CACHE면 거른 후보의 최대 히트율, 그 밖에는 null */
  expectedHitRate: number | null
  reason: string
}

export interface RecommendInput {
  requestCount: number
  writeRatio: number
  /** 허용 staleness(초). null이면 제한 없음 */
  maxStalenessSec: number | null
  /** ttlSec 오름차순 */
  points: readonly CurvePoint[]
  excludedTtlsSec?: readonly number[]
  params?: RecommendParams
}

export const exceedsStaleness = (ttlSec: number, maxStalenessSec: number | null) =>
  maxStalenessSec !== null && ttlSec > maxStalenessSec

export const exceedsStaleRate = (staleRate: number, maxStaleRate: number) => staleRate > maxStaleRate + EPSILON

/** 0.004 → "0.4%", 0.93 → "93%" (소수 둘째 자리까지) */
const percent = (ratio: number) => `${Math.round(ratio * 10000) / 100}%`
const seconds = (ttls: readonly number[]) => ttls.map((ttl) => `${ttl}초`).join(', ')

export function recommend({
  requestCount,
  writeRatio,
  maxStalenessSec,
  points,
  excludedTtlsSec = [],
  params = DEFAULT_PARAMS,
}: RecommendInput): Recommendation {
  const { maxStaleRate, kneeRatio, minRequestCount, minHitRate } = params
  const note = excludedTtlsSec.length ? ` · 로그 기간이 짧아 ${seconds(excludedTtlsSec)} 후보 제외` : ''
  const result = (verdict: Verdict, reason: string, hit: number | null = null, ttlSec: number | null = null) => ({
    verdict,
    ttlSec,
    expectedHitRate: hit,
    reason,
  })

  if (requestCount < minRequestCount) {
    return result('INSUFFICIENT_DATA', `요청 ${requestCount}건으로 기준 ${minRequestCount}건보다 적음${note}`)
  }
  if (points.length === 0) {
    const excluded = excludedTtlsSec.length ? ` (제외: ${seconds(excludedTtlsSec)})` : ''
    return result('INSUFFICIENT_DATA', `로그 기간이 짧아 평가할 TTL 후보가 없음${excluded}`)
  }

  const withinStaleness = points.filter((p) => !exceedsStaleness(p.ttlSec, maxStalenessSec))
  if (withinStaleness.length === 0) {
    return result('DONT_CACHE', `허용 staleness ${maxStalenessSec}초 이하인 TTL 후보가 없음${note}`)
  }
  const eligible = withinStaleness.filter((p) => !exceedsStaleRate(p.staleRate, maxStaleRate))
  if (eligible.length === 0) {
    const lowest = Math.min(...withinStaleness.map((p) => p.staleRate))
    return result(
      'DONT_CACHE',
      `모든 TTL 후보에서 stale 비율이 ${percent(maxStaleRate)}를 넘음 (가장 낮은 값 ${percent(lowest)})${note}`,
    )
  }

  const maxHit = Math.max(...eligible.map((p) => p.hitRate))
  if (maxHit < minHitRate - EPSILON) {
    return result(
      'DONT_CACHE',
      `최대 히트율 ${percent(maxHit)}로 기준 ${percent(minHitRate)} 미만, 쓰기 비율 ${percent(writeRatio)}${note}`,
      maxHit,
    )
  }

  const pick = eligible.find((p) => p.hitRate >= maxHit * kneeRatio - EPSILON)!
  return result(
    'CACHE',
    `TTL ${pick.ttlSec}초에서 최대 히트율 ${percent(maxHit)}의 ${percent(kneeRatio)}에 도달 ` +
      `(예상 히트율 ${percent(pick.hitRate)}, stale ${percent(pick.staleRate)})${note}`,
    pick.hitRate,
    pick.ttlSec,
  )
}
