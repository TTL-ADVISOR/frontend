import { ApiError } from '../../api/client'

/** 서버 오류를 붙일 수 있는 칸 */
export type PolicyField = 'pattern' | 'maxStalenessSec'

export interface ServerFieldError {
  /** 보낸 배열 안 순번 */
  index: number
  field: PolicyField
}

/** details 키에서 `[순번].필드`를 찾는다. 예: "policies[1].pattern", "[2].maxStalenessSec", "savePolicies.policies[0]" */
const INDEXED_KEY = /\[(\d+)\](?:\.(\w+))?/

/**
 * 400 INVALID_REQUEST의 details에서 행별 오류를 꺼낸다 (API.md "에러 응답": details에 필드별 사유).
 * 서버 문구(합니다체)는 쓰지 않고 칸만 찾는다. 문구는 화면에서 칸에 맞게 고른다.
 * 필드를 알 수 없거나 method 오류면 패턴 칸에 붙인다 (메서드는 고를 수 없어 고칠 곳이 패턴뿐이다).
 */
export function readServerFieldErrors(error: unknown): ServerFieldError[] {
  if (!(error instanceof ApiError) || error.code !== 'INVALID_REQUEST') return []
  const found: ServerFieldError[] = []
  for (const key of Object.keys(error.details)) {
    const match = INDEXED_KEY.exec(key)
    if (!match) continue
    found.push({ index: Number(match[1]), field: match[2] === 'maxStalenessSec' ? 'maxStalenessSec' : 'pattern' })
  }
  return found
}

/** 칸에 붙이는 서버 오류 문구. 클라이언트 검사를 통과했는데 서버가 거절한 경우다 */
export const SERVER_FIELD_MESSAGES: Record<PolicyField, string> = {
  pattern: '서버가 이 패턴을 받지 않았어요. 형식과 중복을 다시 확인해 주세요.',
  maxStalenessSec: '서버가 이 값을 받지 않았어요. 1 이상의 정수인지 확인해 주세요.',
}
