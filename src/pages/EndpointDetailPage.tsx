import { useParams } from 'react-router'
import { isDone } from '../api/analyses'
import { ErrorMessage } from '../components/QueryState'
import { SkeletonRows } from '../components/Skeleton'
import EndpointDetail from '../features/analyses/EndpointDetail'
import { endpointName } from '../features/analyses/format'
import { useAnalysis, useEndpointResult } from '../features/analyses/queries'

/** 엔드포인트 상세 (API 4-4). 적용된 기준과 제외된 TTL 후보는 분석 결과(4-3)에서 가져온다 */
export default function EndpointDetailPage() {
  const params = useParams()
  const analysisId = Number(params.analysisId)
  const resultId = Number(params.resultId)
  const analysis = useAnalysis(analysisId)
  const detail = useEndpointResult(analysisId, resultId)

  const failed = detail.isError ? detail : analysis.isError && !analysis.data ? analysis : null
  if (failed) return <ErrorMessage error={failed.error} onRetry={() => failed.refetch()} />
  if (!detail.data || !analysis.data) return <SkeletonRows label="엔드포인트 결과를 불러오는 중…" />

  return (
    <section className="stack analysis" aria-labelledby="endpoint-title">
      <h2 id="endpoint-title" className="section-title endpoint-title">
        <code>{endpointName(detail.data)}</code>
      </h2>
      {isDone(analysis.data) && (
        <EndpointDetail key={resultId} analysisId={analysisId} detail={detail.data} analysisParams={analysis.data.params} />
      )}
    </section>
  )
}
