import { useState } from 'react'
import type { AnalysisParams, CurvePoint, EndpointDetail as Detail } from '../../api/analyses'
import AiExplanation from './AiExplanation'
import CurveChart from './CurveChart'
import {
  formatBytes,
  formatCount,
  formatLatency,
  formatMillis,
  formatRate,
  formatSeconds,
  VERDICT_LABELS,
} from './format'
import { DEFAULT_PARAMS, exceedsStaleness, exceedsStaleRate, recommend, type RecommendParams } from './recommend'

interface Props {
  analysisId: number
  detail: Detail
  analysisParams: AnalysisParams
}

/** 엔드포인트 하나: 추천과 근거 → 허용 staleness 슬라이더 → 곡선 → TTL별 값 표 */
export default function EndpointDetail({ analysisId, detail, analysisParams }: Props) {
  // 슬라이더를 움직이기 전에는 undefined. 서버가 준 판정과 근거를 그대로 보여 준다
  const [chosen, setChosen] = useState<number | null>()
  const staleness = chosen === undefined ? detail.maxStalenessSec : chosen
  const changed = staleness !== detail.maxStalenessSec
  const params: RecommendParams = {
    ...DEFAULT_PARAMS,
    maxStaleRate: analysisParams.maxStaleRate,
    kneeRatio: analysisParams.kneeRatio,
  }
  const shown = changed
    ? recommend({
        ...detail,
        maxStalenessSec: staleness,
        excludedTtlsSec: analysisParams.excludedTtlsSec,
        params,
      })
    : {
        verdict: detail.verdict,
        ttlSec: detail.recommendedTtlSec,
        expectedHitRate: detail.expectedHitRate,
        reason: detail.reason,
      }
  const pick = detail.points.find((p) => p.ttlSec === shown.ttlSec)
  // 슬라이더 눈금: TTL 후보 + 분석에 적용된 값 + 제한 없음(맨 끝)
  const steps: (number | null)[] = [
    ...new Set([...detail.points.map((p) => p.ttlSec), ...(detail.maxStalenessSec ? [detail.maxStalenessSec] : [])]),
  ].sort((a, b) => a - b)
  steps.push(null)
  const stepLabel = (value: number | null) => (value === null ? '제한 없음' : formatSeconds(value))

  return (
    <div className="stack endpoint-detail">
      <section className="recommendation" aria-label="추천" aria-live="polite">
        <p className="recommendation__head">
          <span className="recommendation__label">{shown.verdict === 'CACHE' ? '추천 TTL' : '판정'}</span>
          {shown.ttlSec !== null && shown.verdict === 'CACHE' ? (
            <strong className="recommendation__ttl">
              {formatSeconds(shown.ttlSec)}
              {shown.ttlSec >= 60 && <span className="recommendation__raw">{formatCount(shown.ttlSec)}초</span>}
            </strong>
          ) : (
            <strong className="recommendation__verdict">{VERDICT_LABELS[shown.verdict]}</strong>
          )}
        </p>
        <p className="recommendation__reason">{shown.reason}</p>
        {pick && (
          <dl className="recommendation__facts">
            <Fact label="예상 히트율" value={formatRate(pick.hitRate)} />
            <Fact label="오래된 응답" value={formatRate(pick.staleRate)} />
            {pick.savedBackendMs > 0 && (
              <Fact label="아끼는 백엔드 응답 시간" value={formatMillis(pick.savedBackendMs)} />
            )}
            {pick.peakMemoryBytes > 0 && <Fact label="최대 메모리" value={formatBytes(pick.peakMemoryBytes)} />}
          </dl>
        )}
      </section>

      <AiExplanation analysisId={analysisId} resultId={detail.id} />

      <dl className="stat-strip analysis-stats endpoint-stats" aria-label="엔드포인트 요약">
        <Stat label="요청 수" value={formatCount(detail.requestCount)} />
        <Stat label="고유 키" value={formatCount(detail.uniqueKeys)} />
        <Stat label="쓰기 비율" value={formatRate(detail.writeRatio)} />
        {detail.avgLatencyMs !== null && <Stat label="평균 응답 시간" value={formatLatency(detail.avgLatencyMs)} />}
        {detail.medianChangeIntervalSec !== null && (
          <Stat label="관측된 변경 주기" value={formatSeconds(detail.medianChangeIntervalSec)} />
        )}
      </dl>

      {detail.points.length === 0 ? (
        <div className="empty">
          <p className="empty__title">곡선을 그리지 않았어요</p>
          <p className="muted">요청이 적어 TTL별 히트율을 믿기 어려워요. 로그를 더 모아 다시 분석해 보세요.</p>
        </div>
      ) : (
        <>
          <section className="staleness" aria-labelledby="staleness-title">
            <div className="section-head">
              <h2 id="staleness-title" className="section-title">
                허용 staleness
              </h2>
              <output className="staleness__value" htmlFor="staleness-slider">
                {stepLabel(staleness)}
              </output>
            </div>
            <input
              id="staleness-slider"
              type="range"
              className="staleness__slider"
              min={0}
              max={steps.length - 1}
              step={1}
              value={steps.indexOf(staleness)}
              onChange={(event) => setChosen(steps[Number(event.target.value)])}
              aria-labelledby="staleness-title"
              aria-valuetext={stepLabel(staleness)}
            />
            <p className="staleness__hint">
              데이터가 이만큼 늦게 반영돼도 괜찮다면 몇 초를 추천하는지 바로 계산해요. 저장되지는 않아요.
              {changed && (
                <>
                  {' '}
                  <button type="button" className="link-button" onClick={() => setChosen(undefined)}>
                    분석 값({stepLabel(detail.maxStalenessSec)})으로 되돌리기
                  </button>
                </>
              )}
            </p>
          </section>

          <CurveChart points={detail.points} recommendation={shown} maxStalenessSec={staleness} params={params} />

          <PointTable points={detail.points} pickTtl={shown.ttlSec} staleness={staleness} params={params} />
        </>
      )}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function PointTable({
  points,
  pickTtl,
  staleness,
  params,
}: {
  points: CurvePoint[]
  pickTtl: number | null
  staleness: number | null
  params: RecommendParams
}) {
  return (
    <div className="table-scroll">
      <table className="data-table point-table" aria-label="TTL별 값">
        <thead>
          <tr>
            <th scope="col">TTL</th>
            <th scope="col" className="data-table__num">
              예상 히트율
            </th>
            <th scope="col" className="data-table__num">
              오래된 응답
            </th>
            <th scope="col" className="data-table__num">
              아끼는 시간
            </th>
            <th scope="col" className="data-table__num">
              최대 메모리
            </th>
            <th scope="col">비고</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => {
            const picked = point.ttlSec === pickTtl
            const excluded = exceedsStaleness(point.ttlSec, staleness)
              ? '허용 staleness 초과'
              : exceedsStaleRate(point.staleRate, params.maxStaleRate)
                ? `오래된 응답 ${formatRate(params.maxStaleRate)} 초과`
                : null
            return (
              <tr key={point.ttlSec} className={excluded ? 'point-table__excluded' : undefined}>
                <th scope="row">{formatSeconds(point.ttlSec)}</th>
                <td className="data-table__num">{formatRate(point.hitRate)}</td>
                <td className="data-table__num">{formatRate(point.staleRate)}</td>
                <td className="data-table__num">
                  {point.savedBackendMs > 0 ? formatMillis(point.savedBackendMs) : '-'}
                </td>
                <td className="data-table__num">
                  {point.peakMemoryBytes > 0 ? formatBytes(point.peakMemoryBytes) : '-'}
                </td>
                <td>
                  {picked ? <strong className="point-table__pick">추천</strong> : null}
                  {excluded && <span className="point-table__why">{excluded}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
