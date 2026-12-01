import { describe, expect, it } from 'vitest'
import { doneAnalysis } from '../../mocks/analysisData'
import { endpointName, formatRate, formatSeconds, withJosa } from './format'
import { filterEndpoints, overallHitRate, sortEndpoints } from './table'

const rows = doneAnalysis().endpoints!
const names = (list: typeof rows) => list.map(endpointName)

describe('엔드포인트 표 정렬·필터', () => {
  it('추천 TTL로 정렬하면 TTL이 없는 행(비추천·데이터 부족)은 방향과 상관없이 맨 뒤에 둔다', () => {
    const desc = names(sortEndpoints(rows, { key: 'ttl', dir: 'desc' }))
    const asc = names(sortEndpoints(rows, { key: 'ttl', dir: 'asc' }))
    expect(desc.slice(0, 4)).toEqual(['GET /banners', 'GET /categories', 'GET /products/:id', 'GET /products'])
    expect(asc.slice(0, 4)).toEqual(['GET /products', 'GET /products/:id', 'GET /categories', 'GET /banners'])
    // 남은 행은 요청 수가 많은 순
    expect(desc.slice(4)).toEqual(['GET /users/:id/cart', 'GET /orders/:id', 'GET /search'])
    expect(asc.slice(4)).toEqual(desc.slice(4))
  })

  it('경로 이름은 가나다·숫자 순으로, 쓰기 비율은 큰 값부터 정렬한다', () => {
    expect(names(sortEndpoints(rows, { key: 'endpoint', dir: 'asc' }))[0]).toBe('GET /banners')
    expect(names(sortEndpoints(rows, { key: 'writes', dir: 'desc' }))[0]).toBe('GET /users/:id/cart')
  })

  it('경로 검색(대소문자 무시)과 판정 거르기를 함께 쓴다', () => {
    expect(names(filterEndpoints(rows, 'PRODUCTS', 'ALL'))).toEqual(['GET /products/:id', 'GET /products'])
    expect(names(filterEndpoints(rows, '', 'DONT_CACHE'))).toEqual(['GET /users/:id/cart', 'GET /orders/:id'])
    expect(filterEndpoints(rows, 'cart', 'CACHE')).toEqual([])
  })

  it('전체 예상 히트율은 캐시 추천 엔드포인트의 히트 수를 전체 요청 수로 나눈 값이다', () => {
    // (210000×0.74 + 64000×0.68 + 31000×0.88 + 4200×0.99) / 336280
    expect(overallHitRate(rows, 336280)).toBeCloseTo(0.685, 3)
    expect(overallHitRate(rows, 0)).toBeNull()
  })
})

describe('숫자 표기', () => {
  it('초를 큰 단위 두 개까지 사람이 읽는 길이로 쓴다', () => {
    expect([1, 30, 60, 90, 300, 3600, 3661, 21600, 86400].map(formatSeconds)).toEqual([
      '1초',
      '30초',
      '1분',
      '1분 30초',
      '5분',
      '1시간',
      '1시간 1분',
      '6시간',
      '1일',
    ])
  })

  it('비율은 10% 이상이면 정수, 그보다 작으면 소수 한 자리까지 쓴다', () => {
    expect([0, 0.004, 0.0004, 0.068, 0.685, 1].map(formatRate)).toEqual([
      '0%',
      '0.4%',
      '0.1% 미만',
      '6.8%',
      '69%',
      '100%',
    ])
  })

  it('받침에 맞춰 조사를 붙인다', () => {
    expect(withJosa('10시간', '이라', '라')).toBe('10시간이라')
    expect(withJosa('5초', '이라', '라')).toBe('5초라')
    expect(withJosa('6시간·1일', '은', '는')).toBe('6시간·1일은')
  })
})
