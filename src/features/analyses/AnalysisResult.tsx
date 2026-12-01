import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { isAnalysisRunning, isDone, type Analysis } from '../../api/analyses'
import type { UploadSummary } from '../../api/uploads'
import Icon from '../../components/Icon'
import { ErrorMessage } from '../../components/QueryState'
import { SkeletonRows } from '../../components/Skeleton'
import { useToast } from '../toast/context'
import AnalysisDashboard from './AnalysisDashboard'

interface Props {
  analysis: UseQueryResult<Analysis>
  uploads: UploadSummary[]
  /** 이 화면에서 방금 실행한 분석이면 끝났을 때 알림을 띄운다 */
  announce: boolean
}

/** 가장 최근 분석의 상태별 화면: 진행 중 → 실패 → 결과 */
export default function AnalysisResult({ analysis, uploads, announce }: Props) {
  const toast = useToast()
  const announced = useRef(false)
  const status = analysis.data?.status

  useEffect(() => {
    if (!announce || announced.current || !status || isAnalysisRunning(status)) return
    announced.current = true
    if (status === 'DONE') toast.show('분석을 마쳤어요.', 'success')
    else toast.show('분석하지 못했어요.', 'warning')
  }, [announce, status, toast])

  // 폴링 중 한 번 실패해도 마지막으로 받은 상태는 계속 보여 준다
  if (analysis.data === undefined) {
    if (analysis.isError) return <ErrorMessage error={analysis.error} onRetry={() => analysis.refetch()} />
    return <SkeletonRows label="분석 결과를 불러오는 중…" />
  }

  const data = analysis.data
  const upload = uploads.find((item) => item.id === data.uploadId)
  if (isAnalysisRunning(data.status)) return <Progress analysis={data} filename={upload?.filename} />
  if (data.status === 'FAILED') {
    return (
      <p className="next-step next-step--error" role="alert">
        <Icon name="alert" />
        <span>분석하지 못했어요. {data.failureReason}</span>
      </p>
    )
  }
  if (!isDone(data)) return null
  const parsedCount = uploads.filter((item) => item.status === 'PARSED').length
  return <AnalysisDashboard analysis={data} upload={upload} showFilename={parsedCount > 1} />
}

function Progress({ analysis, filename }: { analysis: Analysis; filename: string | undefined }) {
  const candidates = analysis.params.candidateTtlsSec.length
  return (
    <div role="status" className="analysis-progress">
      <p className="analysis-progress__title">
        {analysis.status === 'PENDING' ? '분석을 기다리는 중…' : '분석하는 중…'}
      </p>
      <p className="muted">
        {filename ? `${filename}의 ` : ''}요청을 엔드포인트별로 묶고, TTL 후보 {candidates}개마다 캐시를 흉내 내 다시
        재생해요. 끝나면 이 화면이 바뀌어요.
      </p>
      <div className="progress-indeterminate" role="progressbar" aria-label="분석 중">
        <span />
      </div>
    </div>
  )
}
