import { RECOMMENDED, SAMPLE } from './sample'

/** TTL 후보 하나의 예시 값: 히트율(%)과 오래된 응답 비율(%) */
export type CurvePoint = { label: string; hit: number; stale: number }

/**
 * 첫 화면 결과 예시의 엔드포인트 하나.
 * - cache: 곡선과 추천 지점(pick = 곡선 안 순번)
 * - dont: 곡선만 (히트율이 10%에 못 미친다)
 * - insufficient: 요청이 적어 곡선이 없다
 */
export type EndpointExample =
  | { endpoint: string; verdict: 'cache'; curve: readonly CurvePoint[]; pick: number }
  | { endpoint: string; verdict: 'dont'; curve: readonly CurvePoint[] }
  | { endpoint: string; verdict: 'insufficient' }

export type Verdict = EndpointExample['verdict']

/** 모든 예시 곡선은 같은 TTL 후보(1초 ~ 1시간)를 쓴다 */
const curve = (hit: readonly number[], stale: readonly number[]): CurvePoint[] =>
  SAMPLE.map(({ label }, i) => ({ label, hit: hit[i], stale: stale[i] }))

const NO_STALE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

/**
 * 표에 보이는 엔드포인트 일곱 개. 판정 세 종류가 모두 보이게 골랐다.
 * 값은 지어낸 예시지만 설계 문서의 추천 규칙(오래된 응답 1% 이하인 후보 중, 최대 히트율의 90%에 처음 닿는
 * 가장 짧은 TTL / 히트율 10% 미만이면 캐시 비추천)을 그대로 따르도록 맞췄다 (examples.test.ts가 확인한다).
 */
export const EXAMPLES: readonly EndpointExample[] = [
  // 상품 상세: 자주 읽히고 가끔 바뀐다. 다른 화면(로그인 오른쪽 면, 설정 예시)도 이 값을 쓴다
  { endpoint: 'GET /products/:id', verdict: 'cache', curve: SAMPLE, pick: RECOMMENDED },
  // 상품 목록: 새 상품이 자주 붙어 1분부터 오래된 응답이 1%를 넘는다
  {
    endpoint: 'GET /products',
    verdict: 'cache',
    curve: curve([5, 22, 38, 68, 71, 73, 74, 74, 74, 74], [0, 0.1, 0.2, 0.6, 1.2, 2.3, 4.8, 7.5, 11, 14]),
    pick: 3,
  },
  // 카테고리: 거의 바뀌지 않아 오래된 응답이 없고, 10분이면 최대 히트율의 90%를 넘는다
  {
    endpoint: 'GET /categories',
    verdict: 'cache',
    curve: curve([8, 25, 38, 58, 70, 79, 88, 96, 98, 99], NO_STALE),
    pick: 7,
  },
  // 배너: 요청이 드물어 TTL이 길어야 히트율이 오른다
  {
    endpoint: 'GET /banners',
    verdict: 'cache',
    curve: curve([1, 4, 8, 18, 30, 45, 62, 74, 88, 99], NO_STALE),
    pick: 9,
  },
  // 장바구니: 사용자마다 달라 같은 요청이 거의 다시 오지 않고, 쓰기가 잦다
  {
    endpoint: 'GET /users/:id/cart',
    verdict: 'dont',
    curve: curve([0, 0, 1, 2, 3, 4, 5, 6, 6, 6], [0, 0.4, 0.9, 2.1, 3.5, 5.2, 8, 11, 15, 18]),
  },
  {
    endpoint: 'GET /orders/:id',
    verdict: 'dont',
    curve: curve([0, 0, 0, 1, 1, 2, 2, 3, 3, 3], [0, 0, 0, 0.2, 0.4, 0.6, 0.9, 1.3, 2, 2.6]),
  },
  { endpoint: 'GET /search', verdict: 'insufficient' },
]

export const DEFAULT_ENDPOINT = EXAMPLES[0].endpoint

export const VERDICT_LABELS: Record<Verdict, string> = {
  cache: '캐시 추천',
  dont: '캐시 비추천',
  insufficient: '데이터 부족',
}

/** 표 한 행에 보이는 값. 곡선에서 꺼내 표와 오른쪽 설명이 어긋나지 않게 한다 */
export function rowOf(example: EndpointExample): { ttl: string | null; hit: string; stale: string } {
  if (example.verdict === 'insufficient') return { ttl: null, hit: '-', stale: '-' }
  if (example.verdict === 'dont') return { ttl: null, hit: `${maxHitOf(example.curve)}%`, stale: '-' }
  const pick = example.curve[example.pick]
  return { ttl: pick.label, hit: `${pick.hit}%`, stale: `${pick.stale}%` }
}

export function maxHitOf(points: readonly CurvePoint[]): number {
  return Math.max(...points.map((p) => p.hit))
}

/** 오래된 응답이 처음 1%를 넘는 후보의 순번 (없으면 -1) */
export function firstStaleIndex(points: readonly CurvePoint[]): number {
  return points.findIndex((p) => p.stale > 1)
}

/** 오른쪽 설명 한두 문장. 숫자는 모두 곡선에서 꺼낸다 */
export function reasonOf(example: EndpointExample): string {
  if (example.verdict === 'insufficient') {
    return '요청이 너무 적어 TTL별 히트율을 믿기 어려워요. 로그를 더 모아 다시 분석해 보세요.'
  }
  const { curve: points } = example
  const maxHit = maxHitOf(points)
  const stale = points[firstStaleIndex(points)]
  if (example.verdict === 'dont') {
    const last = points.at(-1)!
    return (
      `${last.label}까지 늘려도 히트율이 ${maxHit}%에 그쳐요. 10%에 못 미쳐 캐시를 두지 않는 편이 나아요.` +
      (stale ? ` ${stale.label}부터는 오래된 응답도 1%를 넘어요.` : '')
    )
  }
  const pick = points[example.pick]
  const more = pick.hit < maxHit ? `더 늘려도 ${maxHit}%까지만 오르고` : '후보 중 히트율이 가장 높고'
  const staleText = stale ? `${stale.label}부터는 오래된 응답이 1%를 넘어요.` : '오래된 응답은 끝까지 1%를 넘지 않아요.'
  return `${withMyeon(pick.label)} 예상 히트율 ${pick.hit}%. ${more}, ${staleText}`
}

/** "1분이면", "30초면"처럼 받침에 맞춰 (이)면을 붙인다 */
function withMyeon(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  const hasFinal = code >= 0 && code < 11172 && code % 28 !== 0
  return `${word}${hasFinal ? '이면' : '면'}`
}
