import { apiFetch } from './client'

/** v1은 GET만 캐시 대상이라 정책 메서드도 GET뿐이다 */
export type PolicyMethod = 'GET'

/** 3-2 저장 요청 항목 */
export interface PolicyInput {
  method: PolicyMethod
  pattern: string
  /** null이면 분석 기본값(기본은 제한 없음)을 쓴다 */
  maxStalenessSec: number | null
  /** true면 경로를 묶을 때 자동 규칙보다 먼저 쓴다 */
  isCustomPattern: boolean
}

/** 3-1 목록, 3-2 저장 응답 항목 */
export interface Policy extends PolicyInput {
  id: number
}

/** DB 컬럼(endpoint_policy.pattern VARCHAR(255))과 같은 한도 */
export const PATTERN_MAX = 255
/** 한 번에 저장할 수 있는 정책 수 (서버 B8과 같은 한도) */
export const POLICIES_MAX = 200
/** DB 컬럼(max_staleness_sec INT)에 들어가는 가장 큰 값 */
export const STALENESS_MAX = 2_147_483_647

export function listPolicies(projectId: number): Promise<Policy[]> {
  return apiFetch(`/projects/${projectId}/policies`)
}

/** 프로젝트의 정책 전체를 요청 배열로 바꾼다 (빈 배열이면 모두 지운다) */
export function savePolicies(projectId: number, policies: PolicyInput[]): Promise<Policy[]> {
  return apiFetch(`/projects/${projectId}/policies`, { method: 'PUT', body: policies })
}
