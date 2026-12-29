import { http, HttpResponse } from 'msw'
import type { Analysis, ExplanationState } from '../api/analyses'
import { doneAnalysis, endpointDetail, exportText, unfinishedAnalysis } from './analysisData'

const error = (status: number, code: string, message: string, details: Record<string, unknown> = {}) =>
  HttpResponse.json({ code, message, details }, { status })

/** 분석 한 건이 어떻게 끝날지: 몇 번 조회한 뒤 DONE 또는 FAILED가 되는지 */
interface MockRun {
  id: number
  uploadId: number
  /** 이만큼 조회하는 동안 PENDING(첫 조회) → RUNNING이고, 그다음부터 끝난 상태를 준다 */
  pollsUntilFinished: number
  outcome: 'DONE' | 'FAILED'
  failureReason?: string
  polls: number
}

export interface AnalysisMockOptions {
  /** 처음부터 있는 분석 */
  runs?: Omit<MockRun, 'polls'>[]
  /** 파싱이 끝나지 않은 업로드 (분석을 실행하면 409 UPLOAD_NOT_PARSED) */
  unparsedUploadIds?: number[]
  /** 새로 실행한 분석의 id */
  nextId?: number
  /** 새로 실행한 분석이 끝나기까지 조회 수와 결과 */
  newRun?: Pick<MockRun, 'pollsUntilFinished' | 'outcome' | 'failureReason'>
  /** AI 설명. 생략하면 켜져 있고 아직 만든 설명이 없다. createError를 주면 만들기가 그 오류로 실패한다 */
  ai?: { enabled?: boolean; createError?: { status: number; code: string } }
  /** 분석을 새로 만들었을 때 (개발용 목이 프로젝트의 가장 최근 분석을 바꾸는 데 쓴다) */
  onCreated?: (run: { id: number; uploadId: number }) => void
}

/**
 * 분석 API(4-1, 4-3, 4-4, 4-5)를 흉내 내는 MSW 핸들러. 분석은 조회할 때마다 한 단계씩 진행한다.
 * 테스트는 조회 수로 진행을 정하고, 개발용 목은 1초 폴링이라 몇 초 뒤 끝난다.
 */
export function analysisHandlers(options: AnalysisMockOptions = {}) {
  const runs = new Map<number, MockRun>()
  for (const run of options.runs ?? []) runs.set(run.id, { ...run, polls: 0 })
  const unparsed = new Set(options.unparsedUploadIds ?? [])
  let nextId = options.nextId ?? 100
  const aiEnabled = options.ai?.enabled ?? true
  const explanations = new Map<number, ExplanationState['explanation']>()

  const stateOf = (run: MockRun): Analysis => {
    if (run.polls >= run.pollsUntilFinished) {
      return run.outcome === 'DONE'
        ? doneAnalysis(run.id, run.uploadId)
        : unfinishedAnalysis('FAILED', run.id, run.uploadId, run.failureReason)
    }
    return unfinishedAnalysis(run.polls === 0 ? 'PENDING' : 'RUNNING', run.id, run.uploadId)
  }

  return [
    http.post('/api/uploads/:uploadId/analyses', ({ params }) => {
      const uploadId = Number(params.uploadId)
      if (unparsed.has(uploadId)) {
        return error(409, 'UPLOAD_NOT_PARSED', '파싱이 끝난 업로드만 분석할 수 있습니다.', {
          uploadId,
          status: 'PARSING',
        })
      }
      const id = nextId++
      runs.set(id, {
        id,
        uploadId,
        pollsUntilFinished: options.newRun?.pollsUntilFinished ?? 3,
        outcome: options.newRun?.outcome ?? 'DONE',
        failureReason: options.newRun?.failureReason,
        polls: 0,
      })
      options.onCreated?.({ id, uploadId })
      return HttpResponse.json({ id, status: 'PENDING' }, { status: 202, headers: { Location: `/api/analyses/${id}` } })
    }),

    http.get('/api/analyses/:analysisId', ({ params }) => {
      const run = runs.get(Number(params.analysisId))
      if (!run) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없습니다.')
      const state = stateOf(run)
      run.polls += 1
      return HttpResponse.json(state)
    }),

    http.get('/api/analyses/:analysisId/endpoints/:resultId', ({ params }) => {
      const run = runs.get(Number(params.analysisId))
      if (!run) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없습니다.')
      if (run.polls < run.pollsUntilFinished || run.outcome !== 'DONE') {
        return error(409, 'ANALYSIS_NOT_DONE', '완료되지 않은 분석입니다.')
      }
      const detail = endpointDetail(Number(params.resultId))
      if (!detail) return error(404, 'ENDPOINT_RESULT_NOT_FOUND', '엔드포인트 결과를 찾을 수 없습니다.')
      return HttpResponse.json(detail)
    }),

    http.get('/api/analyses/:analysisId/endpoints/:resultId/explanation', ({ params }) =>
      HttpResponse.json({ enabled: aiEnabled, explanation: explanations.get(Number(params.resultId)) ?? null }),
    ),

    http.post('/api/analyses/:analysisId/endpoints/:resultId/explanation', ({ params }) => {
      const failure = options.ai?.createError
      if (failure) return error(failure.status, failure.code, '실패')
      const explanation = {
        summary: '이 경로는 응답을 잠깐 저장해 두면 효과가 커요.',
        reasoning: 'TTL을 더 늘려도 히트율은 조금만 오르고, 오래된 데이터를 보여 줄 가능성은 커져요.',
        caution: '데이터를 수정하는 API에서 이 경로의 캐시를 함께 지우는지 확인해 주세요.',
        model: 'gemini-3.8-flash',
        createdAt: '2026-12-29T02:00:00.000Z',
      }
      explanations.set(Number(params.resultId), explanation)
      return HttpResponse.json({ enabled: aiEnabled, explanation })
    }),

    http.get('/api/analyses/:analysisId/export', ({ params, request }) => {
      const run = runs.get(Number(params.analysisId))
      if (!run) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없습니다.')
      if (run.polls < run.pollsUntilFinished || run.outcome !== 'DONE') {
        return error(409, 'ANALYSIS_NOT_DONE', '완료되지 않은 분석입니다.')
      }
      const query = new URL(request.url).searchParams
      const format = query.get('format') === 'json' ? 'json' : 'yaml'
      const verdict = query.get('verdict') === 'ALL' ? 'ALL' : 'CACHE'
      return new HttpResponse(exportText(doneAnalysis(run.id, run.uploadId), format, verdict), {
        headers: { 'Content-Type': format === 'json' ? 'application/json' : 'application/x-yaml' },
      })
    }),
  ]
}
