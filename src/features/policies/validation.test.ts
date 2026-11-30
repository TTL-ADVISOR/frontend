import { describe, expect, it } from 'vitest'
import { findDuplicates, readableSeconds, validatePattern, validateStaleness } from './validation'

describe('validatePattern', () => {
  it.each(['/', '/products/:id', '/posts/:slug/comments', '/users/:userId/', '/v1/orders/:order_id'])(
    '%s는 통과한다',
    (pattern) => {
      expect(validatePattern(pattern)).toBeNull()
    },
  )

  it.each([
    ['', '패턴을 입력해 주세요.'],
    ['posts/:slug', '패턴은 /로 시작해야 해요.'],
    ['/posts/ :slug', '패턴에는 공백을 쓸 수 없어요.'],
    ['/posts?page=1', '쿼리(?)와 #은 빼고 경로만 써 주세요.'],
    ['/posts//:slug', '빈 구간(//)이 있어요. /를 하나만 써 주세요.'],
    ['/posts/{slug}', '바뀌는 구간은 :이름 형식으로 써 주세요.'],
    ['/posts/:', '바뀌는 구간은 :이름 형식으로 써 주세요.'],
    ['/posts/:1st', '바뀌는 구간은 :이름 형식으로 써 주세요.'],
    ['/posts/a:b', '바뀌는 구간은 :이름 형식으로 써 주세요.'],
    ['/a/:id/b/:id', '같은 변수 이름(:id)을 두 번 썼어요.'],
    [`/${'a'.repeat(255)}`, '패턴은 255자까지 쓸 수 있어요.'],
  ])('%s → %s', (pattern, message) => {
    expect(validatePattern(pattern)).toBe(message)
  })
})

describe('validateStaleness', () => {
  it('비우면 제한 없음이라 통과하고, 1 이상의 정수만 받는다', () => {
    expect(validateStaleness('')).toBeNull()
    expect(validateStaleness(' 60 ')).toBeNull()
    expect(validateStaleness('0')).toBe('1초 이상으로 써 주세요.')
    expect(validateStaleness('1.5')).toBe('초 단위 정수로 써 주세요.')
    expect(validateStaleness('-1')).toBe('초 단위 정수로 써 주세요.')
    expect(validateStaleness('5분')).toBe('초 단위 정수로 써 주세요.')
    expect(validateStaleness('2147483648')).toBe('2,147,483,647초까지 쓸 수 있어요.')
  })
})

describe('findDuplicates', () => {
  const row = (pattern: string, isCustomPattern = true) => ({ method: 'GET', pattern, isCustomPattern })

  it('글자가 같은 뒤쪽 행을 찾는다. 대소문자와 끝의 /는 다른 패턴이다', () => {
    const found = findDuplicates([
      row('/products/:id', false),
      row('/products/:id'),
      row('/Products/:id'),
      row('/products/:id/'),
    ])
    expect([...found]).toEqual([[1, '/products/:id']])
  })

  it('커스텀 패턴끼리는 변수 이름만 달라도 중복이다', () => {
    expect([...findDuplicates([row('/posts/:slug'), row('/posts/:id')])]).toEqual([[1, '/posts/:slug']])
    // 자동 패턴은 변수 이름까지 분석이 정하므로 글자가 같을 때만 겹친다
    expect(findDuplicates([row('/posts/:id', false), row('/posts/:slug')]).size).toBe(0)
  })

  it('빈 패턴은 비교하지 않는다', () => {
    expect(findDuplicates([row(''), row('')]).size).toBe(0)
  })
})

describe('readableSeconds', () => {
  it('1분 이상을 두 단위까지 읽기 쉽게 쓴다', () => {
    expect(readableSeconds(30)).toBeNull()
    expect(readableSeconds(60)).toBe('1분')
    expect(readableSeconds(300)).toBe('5분')
    expect(readableSeconds(5400)).toBe('1시간 30분')
    expect(readableSeconds(86_400)).toBe('1일')
    expect(readableSeconds(90_061)).toBeNull()
  })
})
