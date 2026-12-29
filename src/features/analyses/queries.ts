import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createExplanation,
  exportAnalysis,
  getAnalysis,
  getEndpointResult,
  getExplanation,
  isAnalysisRunning,
  runAnalysis,
  type ExportFormat,
  type ExportVerdict,
} from '../../api/analyses'
import type { ProjectSummary } from '../../api/projects'
import { projectKeys } from '../projects/queries'

/** 진행 중인 분석을 다시 확인하는 간격 (API.md 권장 1초) */
export const ANALYSIS_POLL_MS = 1000

export const analysisKeys = {
  detail: (analysisId: number) => ['analyses', analysisId] as const,
  endpoint: (analysisId: number, resultId: number) => ['analyses', analysisId, 'endpoints', resultId] as const,
}

/** 분석 한 건. 끝날 때까지(DONE·FAILED) 1초마다 다시 불러온다. 끝난 결과는 바뀌지 않으니 다시 받지 않는다 */
export function useAnalysis(analysisId: number | null) {
  return useQuery({
    queryKey: analysisKeys.detail(analysisId ?? 0),
    queryFn: () => getAnalysis(analysisId!),
    enabled: analysisId !== null,
    refetchInterval: (query) =>
      query.state.data && isAnalysisRunning(query.state.data.status) ? ANALYSIS_POLL_MS : false,
    staleTime: (query) => (query.state.data && !isAnalysisRunning(query.state.data.status) ? Infinity : 0),
  })
}

/** 엔드포인트 상세. 끝난 분석의 값은 바뀌지 않는다 */
export function useEndpointResult(analysisId: number, resultId: number) {
  return useQuery({
    queryKey: analysisKeys.endpoint(analysisId, resultId),
    queryFn: () => getEndpointResult(analysisId, resultId),
    staleTime: Infinity,
  })
}

const explanationKey = (analysisId: number, resultId: number) =>
  [...analysisKeys.endpoint(analysisId, resultId), 'explanation'] as const

/** 만들어 둔 AI 설명과 기능이 켜져 있는지 */
export function useExplanation(analysisId: number, resultId: number) {
  return useQuery({
    queryKey: explanationKey(analysisId, resultId),
    queryFn: () => getExplanation(analysisId, resultId),
    staleTime: Infinity,
  })
}

/** AI 설명을 만들고, 받은 설명을 바로 화면에 넣는다 */
export function useCreateExplanation(analysisId: number, resultId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => createExplanation(analysisId, resultId),
    onSuccess: (state) => queryClient.setQueryData(explanationKey(analysisId, resultId), state),
  })
}

/** 내보내기 글. 끝난 분석의 값은 바뀌지 않는다 */
export function useExport(analysisId: number, format: ExportFormat, verdict: ExportVerdict) {
  return useQuery({
    queryKey: [...analysisKeys.detail(analysisId), 'export', format, verdict],
    queryFn: () => exportAnalysis(analysisId, format, verdict),
    staleTime: Infinity,
  })
}

/**
 * 업로드 하나로 분석을 실행한다. 받은 분석 id를 프로젝트의 "가장 최근 분석"으로 바로 바꿔
 * 화면이 새 분석을 폴링하게 하고, 프로젝트 목록·상세는 서버 값으로 다시 받는다.
 */
export function useRunAnalysis(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (uploadId: number) => runAnalysis(uploadId),
    onSuccess: async (accepted) => {
      queryClient.setQueryData<ProjectSummary>(projectKeys.detail(projectId), (project) =>
        project ? { ...project, latestAnalysisId: accepted.id } : project,
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId), exact: true }),
        queryClient.invalidateQueries({ queryKey: projectKeys.all, exact: true }),
      ])
    },
  })
}
