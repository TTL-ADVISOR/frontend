import type { EndpointResult, Verdict } from '../../api/analyses'
import { endpointName } from './format'

export type SortKey = 'endpoint' | 'ttl' | 'hit' | 'requests' | 'writes'
export type SortDir = 'asc' | 'desc'
export interface Sort {
  key: SortKey
  dir: SortDir
}
export type VerdictFilter = Verdict | 'ALL'

/** 서버가 주는 순서와 같은 기본 정렬: 요청 수 내림차순 */
export const DEFAULT_SORT: Sort = { key: 'requests', dir: 'desc' }

/** 열을 처음 눌렀을 때의 방향. 글자는 가나다순, 숫자는 큰 값부터 */
export const FIRST_DIR: Record<SortKey, SortDir> = {
  endpoint: 'asc',
  ttl: 'desc',
  hit: 'desc',
  requests: 'desc',
  writes: 'desc',
}

const collator = new Intl.Collator('ko-KR', { numeric: true })

/** 정렬 값. null(추천 TTL이 없는 캐시 비추천·데이터 부족 등)은 방향과 상관없이 맨 뒤로 보낸다 */
function valueOf(row: EndpointResult, key: SortKey): number | string | null {
  switch (key) {
    case 'endpoint':
      return endpointName(row)
    case 'ttl':
      return row.recommendedTtlSec
    case 'hit':
      return row.expectedHitRate
    case 'requests':
      return row.requestCount
    case 'writes':
      return row.writeRatio
  }
}

export function sortEndpoints(rows: readonly EndpointResult[], sort: Sort): EndpointResult[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const left = valueOf(a, sort.key)
    const right = valueOf(b, sort.key)
    if (left === null || right === null) {
      if (left === right) return b.requestCount - a.requestCount
      return left === null ? 1 : -1
    }
    const order =
      typeof left === 'string' && typeof right === 'string'
        ? collator.compare(left, right)
        : Number(left) - Number(right)
    // 값이 같으면 요청 수가 많은 쪽을 위에 둔다
    return order === 0 ? b.requestCount - a.requestCount : order * sign
  })
}

/** 경로 검색(대소문자 무시)과 판정으로 거른다 */
export function filterEndpoints(
  rows: readonly EndpointResult[],
  query: string,
  verdict: VerdictFilter,
): EndpointResult[] {
  const needle = query.trim().toLowerCase()
  return rows.filter(
    (row) =>
      (verdict === 'ALL' || row.verdict === verdict) && (!needle || endpointName(row).toLowerCase().includes(needle)),
  )
}

/** 추천대로 캐시했을 때 전체 요청 중 캐시가 답하는 비율 (캐시 추천 엔드포인트의 히트 수 / 전체 요청 수) */
export function overallHitRate(rows: readonly EndpointResult[], totalRequests: number): number | null {
  if (totalRequests === 0) return null
  const hits = rows
    .filter((row) => row.verdict === 'CACHE')
    .reduce((sum, row) => sum + row.requestCount * (row.expectedHitRate ?? 0), 0)
  return hits / totalRequests
}
