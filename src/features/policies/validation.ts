import { PATTERN_MAX, STALENESS_MAX } from '../../api/policies'

/** 변수 구간: `:` 뒤에 영문자로 시작하는 이름 */
const VARIABLE = /^:[A-Za-z][A-Za-z0-9_]*$/

/**
 * 패턴 형식 (API.md 3-2): `/`로 시작하고, 변하는 구간은 `:이름`으로 쓴다. 통과하면 null.
 * 서버보다 조금 더 엄격하게 본다: 쿼리·공백·빈 구간처럼 로그의 경로와 절대 맞지 않을 모양을 미리 막는다.
 */
export function validatePattern(raw: string): string | null {
  const pattern = raw.trim()
  if (pattern === '') return '패턴을 입력해 주세요.'
  if (!pattern.startsWith('/')) return '패턴은 /로 시작해야 해요.'
  if (pattern.length > PATTERN_MAX) return `패턴은 ${PATTERN_MAX}자까지 쓸 수 있어요.`
  if (/\s/.test(pattern)) return '패턴에는 공백을 쓸 수 없어요.'
  if (/[?#]/.test(pattern)) return '쿼리(?)와 #은 빼고 경로만 써 주세요.'
  if (pattern === '/') return null

  // 끝의 /는 서버가 다른 패턴으로 구분하므로 받는다 (/users/:id/ 같은 경로를 쓰는 API가 있다)
  const segments = pattern.slice(1).replace(/\/$/, '').split('/')
  if (segments.some((segment) => segment === '')) return '빈 구간(//)이 있어요. /를 하나만 써 주세요.'
  const names = new Set<string>()
  for (const segment of segments) {
    const looksVariable = segment.includes(':') || /[{}*]/.test(segment)
    if (!looksVariable) continue
    if (!VARIABLE.test(segment)) return '바뀌는 구간은 :이름 형식으로 써 주세요.'
    if (names.has(segment)) return `같은 변수 이름(${segment})을 두 번 썼어요.`
    names.add(segment)
  }
  return null
}

/** 허용 staleness 입력: 비우면 null(제한 없음), 1 이상의 정수 초. 통과하면 null */
export function validateStaleness(raw: string): string | null {
  const value = raw.trim()
  if (value === '') return null
  if (!/^\d+$/.test(value)) return '초 단위 정수로 써 주세요.'
  const seconds = Number(value)
  if (seconds < 1) return '1초 이상으로 써 주세요.'
  if (seconds > STALENESS_MAX) return `${STALENESS_MAX.toLocaleString('ko-KR')}초까지 쓸 수 있어요.`
  return null
}

/** 입력한 staleness를 요청 값으로. 검사를 통과한 값만 넘긴다 */
export function parseStaleness(raw: string): number | null {
  const value = raw.trim()
  return value === '' ? null : Number(value)
}

/** 화면에서 편집하는 정책 한 줄 중 중복 검사에 쓰는 값 */
export interface PatternRow {
  method: string
  pattern: string
  isCustomPattern: boolean
}

/**
 * (method, pattern) 중복 검사 (서버 B8과 같은 기준). 중복된 뒤쪽 행의 순번 → 앞서 나온 같은 패턴.
 * - 글자가 같으면 중복. 대소문자와 끝의 /는 구분한다.
 * - 커스텀 패턴끼리는 변수 이름만 달라도 같은 경로를 가리키므로 중복이다 (/posts/:slug, /posts/:id).
 */
export function findDuplicates(rows: readonly PatternRow[]): Map<number, string> {
  const exact = new Map<string, string>()
  const shapes = new Map<string, string>()
  const duplicates = new Map<number, string>()
  rows.forEach((row, index) => {
    const pattern = row.pattern.trim()
    if (pattern === '') return
    const exactKey = `${row.method} ${pattern}`
    const shapeKey = `${row.method} ${pattern.replace(/:[^/]*/g, ':')}`
    const earlier = exact.get(exactKey) ?? (row.isCustomPattern ? shapes.get(shapeKey) : undefined)
    if (earlier !== undefined) {
      duplicates.set(index, earlier)
      return
    }
    exact.set(exactKey, pattern)
    if (row.isCustomPattern) shapes.set(shapeKey, pattern)
  })
  return duplicates
}

const UNITS = [
  { seconds: 86_400, label: '일' },
  { seconds: 3_600, label: '시간' },
  { seconds: 60, label: '분' },
] as const

/** 초를 사람이 읽는 단위로: 300 → "5분", 5400 → "1시간 30분". 1분 미만이거나 단위로 나눠지지 않으면 null */
export function readableSeconds(seconds: number): string | null {
  if (!Number.isInteger(seconds) || seconds < 60) return null
  const parts: string[] = []
  let rest = seconds
  for (const unit of UNITS) {
    const count = Math.floor(rest / unit.seconds)
    if (count > 0) parts.push(`${count.toLocaleString('ko-KR')}${unit.label}`)
    rest %= unit.seconds
  }
  if (rest > 0) parts.push(`${rest}초`)
  // 단위가 셋 이상 섞이면 오히려 읽기 어렵다
  return parts.length <= 2 ? parts.join(' ') : null
}
