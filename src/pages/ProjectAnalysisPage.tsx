import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { isAnalysisRunning } from '../api/analyses'
import { ErrorMessage } from '../components/QueryState'
import { SkeletonRows } from '../components/Skeleton'
import AnalysisResult from '../features/analyses/AnalysisResult'
import { useAnalysis } from '../features/analyses/queries'
import RunAnalysis from '../features/analyses/RunAnalysis'
import { useProject } from '../features/projects/queries'
import { useUploads } from '../features/uploads/queries'

/**
 * 분석: 위에 분석 실행 줄, 아래에 가장 최근 분석(상태와 관계없이)의 진행 상태나 결과.
 * 프로젝트는 ProjectLayout이 이미 불러와 둔다.
 */
export default function ProjectAnalysisPage() {
  const projectId = Number(useParams().projectId)
  const [searchParams] = useSearchParams()
  const project = useProject(projectId)
  const uploads = useUploads(projectId)
  const latestId = project.data?.latestAnalysisId ?? null
  const latest = useAnalysis(latestId)
  // 이 화면에서 방금 실행한 분석. 끝나면 알림을 띄운다
  const [startedId, setStartedId] = useState<number>()

  if (uploads.isPending) return <SkeletonRows label="분석할 로그를 불러오는 중…" />
  if (uploads.isError) return <ErrorMessage error={uploads.error} onRetry={() => uploads.refetch()} />

  const fromQuery = Number(searchParams.get('upload')) || undefined
  const hasParsed = uploads.data.some((upload) => upload.status === 'PARSED')

  return (
    <div className="stack analysis">
      <RunAnalysis
        projectId={projectId}
        uploads={uploads.data}
        preferredUploadId={fromQuery ?? latest.data?.uploadId}
        running={latest.data !== undefined && isAnalysisRunning(latest.data.status)}
        hasResult={latest.data?.status === 'DONE'}
        onStarted={setStartedId}
      />
      {latestId !== null ? (
        <AnalysisResult key={latestId} analysis={latest} uploads={uploads.data} announce={latestId === startedId} />
      ) : (
        hasParsed && (
          <div className="empty">
            <p className="empty__title">아직 분석하지 않았어요</p>
            <p className="muted">
              분석을 실행하면 엔드포인트마다 추천 TTL과 예상 히트율, 그렇게 판단한 근거를 보여 드려요.
            </p>
          </div>
        )
      )}
    </div>
  )
}
