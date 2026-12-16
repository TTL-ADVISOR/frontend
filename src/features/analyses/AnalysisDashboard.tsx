import type { DoneAnalysis } from '../../api/analyses'
import type { UploadSummary } from '../../api/uploads'
import { formatDateTime } from '../../lib/format'
import ConfigExport from './ConfigExport'
import EndpointTable from './EndpointTable'
import { formatCount, formatMillis, formatRate, formatSeconds, withJosa } from './format'
import { overallHitRate } from './table'

interface Props {
  analysis: DoneAnalysis
  /** 분석한 업로드 (파일 이름과 로그 기간). 이력에서 지워졌으면 없다 */
  upload: UploadSummary | undefined
  /** 분석할 로그를 고를 수 있으면(둘 이상) 이 결과가 어느 로그의 것인지 적는다 */
  showFilename: boolean
}

/** 끝난 분석: 요약 숫자 한 줄 + 엔드포인트 표 */
export default function AnalysisDashboard({ analysis, upload, showFilename }: Props) {
  const { summary, endpoints } = analysis
  const hitRate = overallHitRate(endpoints, summary.totalRequests)
  const finishedAt = analysis.finishedAt ?? analysis.createdAt

  return (
    <section className="stack analysis-result" aria-labelledby="analysis-result-title">
      <div className="section-head">
        <h2 id="analysis-result-title" className="section-title">
          분석 결과
        </h2>
        <p className="muted analysis-result__meta">
          {upload && showFilename ? `${upload.filename} · ` : ''}
          <time dateTime={finishedAt}>{formatDateTime(finishedAt)}</time>에 분석
        </p>
      </div>

      <dl className="stat-strip analysis-stats" aria-label="분석 요약">
        <div className="stat">
          <dt>분석한 요청</dt>
          <dd>{formatCount(summary.totalRequests)}</dd>
        </div>
        <div className="stat">
          <dt>캐시 추천</dt>
          <dd>
            {formatCount(summary.cacheCount)}
            <span className="stat__of"> / 엔드포인트 {formatCount(summary.endpointCount)}개</span>
          </dd>
        </div>
        {hitRate !== null && (
          <div className="stat">
            <dt>전체 예상 히트율</dt>
            <dd>{formatRate(hitRate)}</dd>
          </div>
        )}
        {/* 로그에 응답 시간이 없으면 계산할 수 없어 0이 온다. 0으로 채우지 않고 칸을 뺀다 */}
        {summary.expectedSavedBackendMs ? (
          <div className="stat">
            <dt>아끼는 백엔드 응답 시간</dt>
            <dd>{formatMillis(summary.expectedSavedBackendMs)}</dd>
          </div>
        ) : null}
      </dl>

      <ExcludedNote excluded={analysis.params.excludedTtlsSec} upload={upload} />

      <EndpointTable analysisId={analysis.id} endpoints={endpoints} />

      <ConfigExport key={analysis.id} analysisId={analysis.id} />
    </section>
  )
}

/** 로그 기간이 짧아 뺀 TTL 후보 (기간의 절반을 넘는 값). 결과를 읽을 때 알아야 해서 표 위에 한 줄로 둔다 */
function ExcludedNote({ excluded, upload }: { excluded: number[]; upload: UploadSummary | undefined }) {
  if (excluded.length === 0) return null
  const labels = excluded.map(formatSeconds)
  const list = withJosa(labels.join('·'), '은', '는')
  const periodSec =
    upload?.rangeStart && upload.rangeEnd ? (Date.parse(upload.rangeEnd) - Date.parse(upload.rangeStart)) / 1000 : null
  const period = periodSec && periodSec >= 1 ? formatSeconds(periodSec) : null
  return (
    <p className="analysis-note">
      {period
        ? `로그 기간이 ${withJosa(period, '이라', '라')} 그 절반을 넘는 TTL 후보 ${list} 빼고 계산했어요.`
        : `로그 기간이 짧아 TTL 후보 ${list} 빼고 계산했어요.`}{' '}
      더 긴 TTL을 보려면 기간이 긴 로그를 올려 주세요.
    </p>
  )
}
