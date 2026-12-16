import { describe, expect, it } from 'vitest'
import { EXAMPLES, reasonOf, rowOf, type CurvePoint, type EndpointExample } from './examples'
import { SAMPLE } from './sample'

/**
 * 설계 문서의 추천 규칙을 그대로 옮긴 것 (예시 값이 규칙과 어긋나지 않는지 보려고 테스트에만 둔다).
 * "최대 히트율"을 모든 후보에서 잴지, 오래된 응답 1% 이하인 후보에서만 잴지 문서가 정하지 않아 둘 다 본다.
 */
function ruleVerdict(points: readonly CurvePoint[], maxOver: 'all' | 'eligible') {
  const eligible = points.map((p, index) => ({ ...p, index })).filter((p) => p.stale <= 1)
  const maxHit = Math.max(...(maxOver === 'all' ? points : eligible).map((p) => p.hit))
  if (maxHit < 10) return { verdict: 'dont' as const }
  return { verdict: 'cache' as const, pick: eligible.find((p) => p.hit >= maxHit * 0.9)?.index }
}

const byEndpoint = (endpoint: string): EndpointExample => EXAMPLES.find((example) => example.endpoint === endpoint)!

describe('결과 예시 데이터', () => {
  it('판정 세 가지를 모두 보여 주고, 엔드포인트가 겹치지 않는다', () => {
    expect(new Set(EXAMPLES.map((example) => example.verdict))).toEqual(new Set(['cache', 'dont', 'insufficient']))
    expect(new Set(EXAMPLES.map((example) => example.endpoint)).size).toBe(EXAMPLES.length)
  })

  it.each(EXAMPLES.filter((example) => example.verdict !== 'insufficient'))(
    '$endpoint 곡선은 같은 TTL 후보를 쓰고, TTL이 길수록 히트율이 줄지 않는다',
    (example) => {
      expect(example.curve.map((p) => p.label)).toEqual(SAMPLE.map((p) => p.label))
      example.curve.slice(1).forEach((p, i) => expect(p.hit).toBeGreaterThanOrEqual(example.curve[i].hit))
    },
  )

  it.each(EXAMPLES.filter((example) => example.verdict !== 'insufficient'))(
    '$endpoint 판정과 추천 TTL은 추천 규칙을 따른다',
    (example) => {
      const expected = example.verdict === 'cache' ? { verdict: 'cache', pick: example.pick } : { verdict: 'dont' }
      expect(ruleVerdict(example.curve, 'all')).toEqual(expected)
      expect(ruleVerdict(example.curve, 'eligible')).toEqual(expected)
    },
  )

  it('표 한 행의 값은 곡선에서 꺼낸다', () => {
    expect(rowOf(byEndpoint('GET /products/:id'))).toEqual({ ttl: '1분', hit: '74%', stale: '0.3%' })
    expect(rowOf(byEndpoint('GET /products'))).toEqual({ ttl: '30초', hit: '68%', stale: '0.6%' })
    // 비추천은 추천 TTL이 없으니 가장 높은 히트율을 보여 준다
    expect(rowOf(byEndpoint('GET /users/:id/cart'))).toEqual({ ttl: null, hit: '6%', stale: '-' })
    expect(rowOf(byEndpoint('GET /search'))).toEqual({ ttl: null, hit: '-', stale: '-' })
  })

  it('설명은 판정마다 숫자를 곡선에서 꺼내 쓴다', () => {
    // 첫 화면이 처음 보여 주는 설명
    expect(reasonOf(byEndpoint('GET /products/:id'))).toBe(
      '1분이면 예상 히트율 74%. 더 늘려도 81%까지만 오르고, 5분부터는 오래된 응답이 1%를 넘어요.',
    )
    // 받침이 없으면 "면"
    expect(reasonOf(byEndpoint('GET /products'))).toBe(
      '30초면 예상 히트율 68%. 더 늘려도 74%까지만 오르고, 1분부터는 오래된 응답이 1%를 넘어요.',
    )
    // 추천 TTL이 가장 높은 히트율이고 오래된 응답이 없는 경우
    expect(reasonOf(byEndpoint('GET /banners'))).toBe(
      '1시간이면 예상 히트율 99%. 후보 중 히트율이 가장 높고, 오래된 응답은 끝까지 1%를 넘지 않아요.',
    )
    expect(reasonOf(byEndpoint('GET /orders/:id'))).toBe(
      '1시간까지 늘려도 히트율이 3%에 그쳐요. 10%에 못 미쳐 캐시를 두지 않는 편이 나아요. 10분부터는 오래된 응답도 1%를 넘어요.',
    )
    expect(reasonOf(byEndpoint('GET /search'))).toMatch(/요청이 너무 적어/)
  })
})
