import type { Verdict } from '../../api/analyses'

const numberFormat = new Intl.NumberFormat('ko-KR')

/** 개수: 335,120 */
export const formatCount = (value: number) => numberFormat.format(value)

const UNITS = [
  { sec: 86400, label: '일' },
  { sec: 3600, label: '시간' },
  { sec: 60, label: '분' },
  { sec: 1, label: '초' },
] as const

/**
 * 초를 사람이 읽는 길이로: 60 → "1분", 90 → "1분 30초", 21600 → "6시간".
 * 큰 단위 두 개까지만 쓴다 (3661 → "1시간 1분").
 */
export function formatSeconds(totalSec: number): string {
  if (totalSec < 1) return `${Math.round(totalSec * 1000)}ms`
  const parts: string[] = []
  let rest = Math.round(totalSec)
  for (const unit of UNITS) {
    const amount = Math.floor(rest / unit.sec)
    if (amount > 0) {
      parts.push(`${amount}${unit.label}`)
      rest -= amount * unit.sec
    }
    if (parts.length === 2) break
  }
  return parts.join(' ')
}

/** 밀리초 합을 길이로: 8,120,400 → "2시간 15분" */
export const formatMillis = (ms: number) => formatSeconds(ms / 1000)

/** 평균 응답 시간처럼 밀리초 그대로 보여 주는 값. 소수 한 자리까지: 50.97460090015044 → "51ms", 48.25 → "48.3ms" */
export const formatLatency = (ms: number) => `${Math.round(ms * 10) / 10}ms`

/**
 * 비율(0~1)을 퍼센트로. 10% 이상은 정수, 그보다 작으면 소수 한 자리까지 쓴다 (0.004 → "0.4%").
 * 오래된 응답처럼 작은 값이 1% 기준과 비교되므로 작은 값은 자르지 않는다.
 */
export function formatRate(rate: number): string {
  const percent = rate * 100
  if (percent === 0) return '0%'
  if (percent >= 10) return `${Math.round(percent)}%`
  const rounded = Math.round(percent * 10) / 10
  return rounded === 0 ? '0.1% 미만' : `${rounded}%`
}

export const VERDICT_LABELS: Record<Verdict, string> = {
  CACHE: '캐시 추천',
  DONT_CACHE: '캐시 비추천',
  INSUFFICIENT_DATA: '데이터 부족',
}

/** 패턴과 메서드를 한 덩어리로: "GET /products/:id" */
export const endpointName = (endpoint: { method: string; pattern: string }) => `${endpoint.method} ${endpoint.pattern}`

/** 마지막 글자 받침에 맞춰 조사를 붙인다: withJosa('10시간', '이라', '라') → "10시간이라", withJosa('5초', '이라', '라') → "5초라" */
export function withJosa(word: string, afterFinal: string, afterVowel: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  const hasFinal = code >= 0 && code < 11172 && code % 28 !== 0
  return `${word}${hasFinal ? afterFinal : afterVowel}`
}

/** 바이트를 읽기 쉬운 단위로: 9,720,000 → "9.3MB" */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : Math.round(value * 10) / 10}${units[unit]}`
}
