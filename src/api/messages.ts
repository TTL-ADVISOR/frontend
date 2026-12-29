/**
 * 서버 오류 코드별로 화면에 보여 줄 문구 (API.md "에러 응답").
 * 서버 message는 합니다체라 화면 말투(해요체)와 섞이므로, 아는 코드는 여기 문구로 바꿔 보여 준다.
 * 모르는 코드가 오면 서버 message를 그대로 쓴다.
 */
export const ERROR_MESSAGES: Record<string, string> = {
  INVALID_REQUEST: '입력한 값을 다시 확인해 주세요.',
  UNAUTHORIZED: '로그인이 필요해요.',
  // 이메일과 비밀번호 중 어느 쪽이 틀렸는지 알리면 가입 여부가 드러나므로 묶어서 안내한다
  INVALID_CREDENTIALS: '이메일 또는 비밀번호가 맞지 않아요.',
  CSRF_TOKEN_INVALID: '보안 확인이 만료됐어요. 새로고침한 뒤 다시 시도해 주세요.',
  FORBIDDEN: '이 작업을 할 권한이 없어요.',
  PROJECT_NOT_FOUND: '프로젝트를 찾을 수 없어요.',
  UPLOAD_NOT_FOUND: '업로드를 찾을 수 없어요.',
  ANALYSIS_NOT_FOUND: '분석을 찾을 수 없어요.',
  ENDPOINT_RESULT_NOT_FOUND: '엔드포인트 결과를 찾을 수 없어요.',
  EMAIL_ALREADY_EXISTS: '이미 가입된 이메일이에요.',
  UPLOAD_NOT_PARSED: '처리가 끝난 업로드만 분석할 수 있어요.',
  ANALYSIS_NOT_DONE: '분석이 끝난 뒤에 볼 수 있어요.',
  RESOURCE_BUSY: '처리 중인 작업이 있어요. 끝난 뒤 다시 시도해 주세요.',
  FILE_TOO_LARGE: '파일은 100MB까지 올릴 수 있어요.',
  UNSUPPORTED_FORMAT: '.jsonl, .log, .txt 파일만 올릴 수 있어요.',
  AI_DISABLED: 'AI 설명 기능이 꺼져 있어요.',
  AI_DAILY_LIMIT_EXCEEDED: '하루에 만들 수 있는 AI 설명을 다 썼어요. 내일 다시 시도해 주세요.',
  AI_RATE_LIMITED: 'AI 사용량 한도에 도달했어요. 잠시 후 다시 시도해 주세요.',
  AI_UNAVAILABLE: 'AI 설명을 만들지 못했어요. 잠시 후 다시 시도해 주세요.',
  NOT_FOUND: '요청한 주소를 찾을 수 없어요.',
  METHOD_NOT_ALLOWED: '지원하지 않는 요청이에요.',
  INTERNAL_ERROR: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
  SERVER_BUSY: '처리 중인 작업이 많아요. 잠시 후 다시 시도해 주세요.',
}

export const NETWORK_ERROR_MESSAGE = '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
export const UNKNOWN_ERROR_MESSAGE = '알 수 없는 오류가 생겼어요.'
