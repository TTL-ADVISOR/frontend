import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { EndpointResult, Verdict } from '../../api/analyses'
import Icon from '../../components/Icon'
import { endpointName, formatCount, formatRate, formatSeconds, VERDICT_LABELS } from './format'
import {
  DEFAULT_SORT,
  filterEndpoints,
  FIRST_DIR,
  sortEndpoints,
  type Sort,
  type SortKey,
  type VerdictFilter,
} from './table'

const FILTERS: { value: VerdictFilter; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'CACHE', label: VERDICT_LABELS.CACHE },
  { value: 'DONT_CACHE', label: VERDICT_LABELS.DONT_CACHE },
  { value: 'INSUFFICIENT_DATA', label: VERDICT_LABELS.INSUFFICIENT_DATA },
]

interface Props {
  analysisId: number
  endpoints: EndpointResult[]
}

/**
 * 엔드포인트 표: 경로 검색 + 판정 거르기 + 열 머리 정렬. 기본은 요청 수가 많은 순(서버 순서)이다.
 * 정렬·필터는 받은 결과 안에서 한다 (API.md 4-3). 판정은 추천 TTL 열에 함께 쓴다 (캐시 추천이면 TTL, 아니면 판정).
 */
export default function EndpointTable({ analysisId, endpoints }: Props) {
  const { projectId } = useParams()
  const [query, setQuery] = useState('')
  const [verdict, setVerdict] = useState<VerdictFilter>('ALL')
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)

  const shown = useMemo(
    () => sortEndpoints(filterEndpoints(endpoints, query, verdict), sort),
    [endpoints, query, verdict, sort],
  )
  const countOf = (value: VerdictFilter) =>
    value === 'ALL' ? endpoints.length : endpoints.filter((row) => row.verdict === value).length

  function sortBy(key: SortKey) {
    setSort((current) =>
      current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: FIRST_DIR[key] },
    )
  }

  const header = (key: SortKey, label: string, numeric = false) => {
    const active = sort.key === key
    return (
      <th
        scope="col"
        className={numeric ? 'data-table__num' : undefined}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        <button type="button" className="sort-button" onClick={() => sortBy(key)}>
          {label}
          {active && (
            <Icon
              name="arrowDown"
              className={`sort-button__icon${sort.dir === 'asc' ? ' sort-button__icon--up' : ''}`}
            />
          )}
        </button>
      </th>
    )
  }

  return (
    <div className="stack endpoint-table">
      <div className="list-toolbar">
        <input
          type="search"
          className="input list-toolbar__search"
          placeholder="경로로 찾기"
          aria-label="엔드포인트 검색"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="segmented" role="group" aria-label="판정으로 거르기">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className="segmented__item"
              aria-pressed={verdict === filter.value}
              onClick={() => setVerdict(filter.value)}
            >
              {filter.label}
              <span className="segmented__count">{countOf(filter.value)}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="muted list-toolbar__none" role="status">
          조건에 맞는 엔드포인트가 없어요.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table endpoint-table__table" aria-label="엔드포인트별 분석 결과">
            <thead>
              <tr>
                {header('endpoint', '엔드포인트')}
                {header('ttl', '추천 TTL', true)}
                {header('hit', '예상 히트율', true)}
                {header('requests', '요청 수', true)}
                {header('writes', '쓰기 비율', true)}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="endpoint-table__name">
                    <Link to={`/projects/${projectId}/analysis/${analysisId}/endpoints/${row.id}`}>
                      <code>{endpointName(row)}</code>
                    </Link>
                  </th>
                  <td className="data-table__num">
                    <Ttl seconds={row.recommendedTtlSec} verdict={row.verdict} />
                  </td>
                  <td className="data-table__num">
                    <HitRate rate={row.expectedHitRate} muted={row.verdict !== 'CACHE'} />
                  </td>
                  <td className="data-table__num">{formatCount(row.requestCount)}</td>
                  <td className="data-table__num">{formatRate(row.writeRatio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/**
 * 추천 TTL: 사람이 읽는 길이(빨강)와 초. 둘이 같으면(30초) 한 번만 쓴다.
 * 캐시 비추천·데이터 부족은 그 자리에 판정을 회색으로 쓴다 (소개 화면 결과 예시와 같다)
 */
function Ttl({ seconds, verdict }: { seconds: number | null; verdict: Verdict }) {
  if (verdict !== 'CACHE' || seconds === null) return <span className="verdict">{VERDICT_LABELS[verdict]}</span>
  const human = formatSeconds(seconds)
  const raw = `${formatCount(seconds)}초`
  return (
    <span className="ttl-cell">
      <strong className="ttl-cell__value">{human}</strong>
      {human !== raw && <span className="ttl-cell__raw">{raw}</span>}
    </span>
  )
}

/** 예상 히트율: 숫자와 작은 막대. 캐시하지 않는 행은 회색 (후보 중 가장 높은 값이라 실제로 얻는 값이 아니다) */
function HitRate({ rate, muted }: { rate: number | null; muted: boolean }) {
  if (rate === null) return <span className="data-table__none">-</span>
  return (
    <span className={`hit-cell${muted ? ' hit-cell--muted' : ''}`}>
      <span className="hit-cell__bar" aria-hidden="true">
        <span style={{ width: `${Math.round(rate * 100)}%` }} />
      </span>
      {formatRate(rate)}
    </span>
  )
}
