import { http, HttpResponse } from 'msw'
import { setupWorker } from 'msw/browser'
import type { User } from '../api/auth'
import type { ProjectSummary } from '../api/projects'
import type { UploadSummary } from '../api/uploads'
import { analysisHandlers } from './analysisHandlers'

/**
 * 개발용 목 (npm run dev:mock). 백엔드 없이 분석 화면을 띄워 보려고, 로그인·프로젝트·업로드·분석을
 * 브라우저 안에서 흉내 낸다. 만들지 않은 API(정책 등)는 그대로 개발 서버 프록시로 넘긴다.
 *
 * 프로젝트마다 분석 상태를 하나씩 보여 준다.
 * 1 상품 API: 끝난 분석 / 2 주문 API: 분석 중(몇 초 뒤 끝남) / 3 검색 API: 실패한 분석
 * 4 회원 API: 로그만 있음 / 5 결제 API: 로그 처리 중 / 6 새 프로젝트: 아무것도 없음
 */
const user: User = {
  id: 1,
  name: '박개발',
  email: 'demo@example.test',
  company: null,
  createdAt: '2026-11-20T10:00:00.000Z',
}

const upload = (over: Partial<UploadSummary> & Pick<UploadSummary, 'id' | 'projectId' | 'filename'>) => ({
  status: 'PARSED' as const,
  processedLines: 336910,
  totalLines: 336910,
  errorLines: 1790,
  rangeStart: '2026-11-22T09:00:00.012Z',
  rangeEnd: '2026-11-22T18:59:59.870Z',
  failureReason: null,
  createdAt: '2026-11-23T10:01:00.000Z',
  errorSamples: [],
  ...over,
})

const projects: ProjectSummary[] = [
  { id: 1, name: '상품 API', createdAt: '2026-11-21T09:00:00.000Z', uploadCount: 2, latestAnalysisId: 7 },
  { id: 2, name: '주문 API', createdAt: '2026-11-21T09:10:00.000Z', uploadCount: 1, latestAnalysisId: 8 },
  { id: 3, name: '검색 API', createdAt: '2026-11-21T09:20:00.000Z', uploadCount: 1, latestAnalysisId: 9 },
  { id: 4, name: '회원 API', createdAt: '2026-11-21T09:30:00.000Z', uploadCount: 1, latestAnalysisId: null },
  { id: 5, name: '결제 API', createdAt: '2026-11-21T09:40:00.000Z', uploadCount: 1, latestAnalysisId: null },
  { id: 6, name: '새 프로젝트', createdAt: '2026-11-21T09:50:00.000Z', uploadCount: 0, latestAnalysisId: null },
]

const uploads = [
  upload({ id: 12, projectId: 1, filename: 'access-1123.jsonl' }),
  upload({
    id: 11,
    projectId: 1,
    filename: 'access-1122.jsonl',
    processedLines: 120400,
    totalLines: 120400,
    errorLines: 0,
    rangeStart: '2026-11-21T00:00:00.000Z',
    rangeEnd: '2026-11-21T05:59:59.000Z',
    createdAt: '2026-11-22T08:00:00.000Z',
  }),
  upload({ id: 21, projectId: 2, filename: 'orders-1124.jsonl' }),
  upload({ id: 31, projectId: 3, filename: 'search-1124.jsonl' }),
  upload({ id: 41, projectId: 4, filename: 'members-1124.jsonl' }),
  upload({
    id: 51,
    projectId: 5,
    filename: 'payments-1125.jsonl',
    status: 'PARSING',
    processedLines: 84000,
    totalLines: null,
    rangeStart: null,
    rangeEnd: null,
  }),
]

const notFound = (code: string) => HttpResponse.json({ code, message: 'not found', details: {} }, { status: 404 })

export const worker = setupWorker(
  http.get('/api/auth/me', () => HttpResponse.json(user)),
  http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
  http.get('/api/projects', () => HttpResponse.json(projects)),
  http.get('/api/projects/:projectId', ({ params }) => {
    const project = projects.find((item) => item.id === Number(params.projectId))
    return project ? HttpResponse.json(project) : notFound('PROJECT_NOT_FOUND')
  }),
  http.get('/api/projects/:projectId/uploads', ({ params }) =>
    HttpResponse.json(
      uploads
        .filter((item) => item.projectId === Number(params.projectId))
        .map(({ errorSamples: _samples, ...summary }) => summary),
    ),
  ),
  http.get('/api/uploads/:uploadId', ({ params }) => {
    const found = uploads.find((item) => item.id === Number(params.uploadId))
    return found ? HttpResponse.json(found) : notFound('UPLOAD_NOT_FOUND')
  }),
  ...analysisHandlers({
    runs: [
      { id: 7, uploadId: 12, pollsUntilFinished: 0, outcome: 'DONE' },
      { id: 8, uploadId: 21, pollsUntilFinished: 6, outcome: 'DONE' },
      {
        id: 9,
        uploadId: 31,
        pollsUntilFinished: 0,
        outcome: 'FAILED',
        failureReason: '서버가 다시 시작되어 분석이 중단되었습니다. 다시 실행해 주세요.',
      },
    ],
    unparsedUploadIds: [51],
    newRun: { pollsUntilFinished: 4, outcome: 'DONE' },
    onCreated: ({ id, uploadId }) => {
      const projectId = uploads.find((item) => item.id === uploadId)?.projectId
      const project = projects.find((item) => item.id === projectId)
      if (project) project.latestAnalysisId = id
    },
  }),
)

export function startMockWorker() {
  return worker.start({ onUnhandledFrame: 'bypass', quiet: true })
}
