import { firstStaleIndex, maxHitOf, type EndpointExample } from './examples'
import { SAMPLE } from './sample'

/**
 * 소개 페이지용 예시 차트: TTL 후보별 히트율 곡선.
 * - 캐시 추천: 최대 히트율의 90% 선과 추천 지점(빨강)
 * - 캐시 비추천: 히트율 10% 기준선 (곡선이 그 아래에 머문다)
 * - 데이터 부족: 곡선 없이 축만 그리고 이유를 적는다 (크기는 같아 화면이 흔들리지 않는다)
 * 오래된 응답이 1%를 넘는 구간은 회색 빗금 + 앰버 글씨로 덮는다 (빨강은 추천에만 쓴다).
 */
const W = 480
const H = 248
const LEFT = 40
const RIGHT = 20
const TOP = 20
const BOTTOM = 40
const plotW = W - LEFT - RIGHT
const plotH = H - TOP - BOTTOM
const LABELS = SAMPLE.map((p) => p.label)

const x = (i: number) => LEFT + (i * plotW) / (LABELS.length - 1)
const y = (percent: number) => TOP + plotH * (1 - percent / 100)

type Props = {
  example: EndpointExample
  /** 처음 그릴 때보다 빠르게 선을 긋는다 (표에서 다른 행을 골랐을 때) */
  quick?: boolean
}

export default function TtlCurve({ example, quick = false }: Props) {
  const className = quick ? 'ttl-curve ttl-curve--quick' : 'ttl-curve'
  const axes = (
    <>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line className="ttl-curve__grid" x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} />
          <text className="ttl-curve__tick" x={LEFT - 8} y={y(v) + 4} textAnchor="end">
            {v}%
          </text>
        </g>
      ))}
      {LABELS.map((label, i) => (
        <text key={label} className="ttl-curve__tick" x={x(i)} y={H - BOTTOM + 20} textAnchor="middle">
          {label}
        </text>
      ))}
    </>
  )

  if (example.verdict === 'insufficient') {
    return (
      <svg
        className={className}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="요청이 적어 TTL별 히트율을 그리지 않았다."
      >
        {axes}
        <text className="ttl-curve__empty" x={LEFT + plotW / 2} y={TOP + plotH / 2} textAnchor="middle">
          요청이 적어 곡선을 그리지 않았어요
        </text>
      </svg>
    )
  }

  const points = example.curve
  const maxHit = maxHitOf(points)
  const staleIndex = firstStaleIndex(points)
  const staleX = staleIndex > 0 ? (x(staleIndex - 1) + x(staleIndex)) / 2 : LEFT
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(p.hit)}`).join(' ')
  const first = points[0]
  const last = points.at(-1)!
  const staleLabel = staleIndex >= 0 ? points[staleIndex].label : null

  let guide: { value: number; label: string }
  let label: string
  if (example.verdict === 'cache') {
    const pick = points[example.pick]
    const staleText = staleLabel ? `${staleLabel}부터는 오래된 응답이 1%를 넘어 제외되고, ` : ''
    guide = { value: maxHit * 0.9, label: '최대 히트율의 90%' }
    label = `TTL별 히트율 예시. ${first.label} ${first.hit}%에서 ${last.label} ${last.hit}%까지 오른다. ${staleText}추천 TTL은 ${pick.label}(히트율 ${pick.hit}%)이다.`
  } else {
    const staleText = staleLabel ? ` ${staleLabel}부터는 오래된 응답도 1%를 넘는다.` : ''
    guide = { value: 10, label: '히트율 10%' }
    label = `TTL별 히트율 예시. ${last.label}까지 늘려도 히트율이 ${maxHit}%에 그쳐 10%에 못 미친다.${staleText}`
  }

  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <pattern id="ttl-curve-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line className="ttl-curve__hatch" x1="0" y1="0" x2="0" y2="6" />
        </pattern>
      </defs>
      {staleIndex >= 0 && (
        <>
          <rect
            className="ttl-curve__excluded"
            fill="url(#ttl-curve-hatch)"
            x={staleX}
            y={TOP}
            width={W - RIGHT - staleX}
            height={plotH}
          />
          <text className="ttl-curve__note ttl-curve__note--warn" x={W - RIGHT - 6} y={TOP + 14} textAnchor="end">
            오래된 응답 1% 초과
          </text>
        </>
      )}

      {axes}

      <line className="ttl-curve__knee" x1={LEFT} x2={W - RIGHT} y1={y(guide.value)} y2={y(guide.value)} />
      <text className="ttl-curve__note" x={LEFT + 6} y={y(guide.value) - 6}>
        {guide.label}
      </text>

      <path className="ttl-curve__line" d={line} pathLength={1} />
      {points.map((p, i) => (
        <circle key={p.label} className="ttl-curve__dot" cx={x(i)} cy={y(p.hit)} r={3} />
      ))}

      {example.verdict === 'cache' && (
        <Pick index={example.pick} hit={points[example.pick].hit} label={points[example.pick].label} />
      )}
    </svg>
  )
}

/**
 * 추천 지점: 빨간 점과 세로 점선, "추천 1분" 글씨.
 * 곡선은 오른쪽으로 갈수록 오르니 글씨는 점 오른쪽 아래에 둔다.
 * 오른쪽 끝 가까이면 자리가 없어 점 왼쪽 위에 둔다 (왼쪽 곡선은 점보다 낮아 겹치지 않는다).
 */
function Pick({ index, hit, label }: { index: number; hit: number; label: string }) {
  const nearRight = index >= LABELS.length - 2
  return (
    <>
      <line className="ttl-curve__pick-rule" x1={x(index)} x2={x(index)} y1={y(hit)} y2={TOP + plotH} />
      <circle className="ttl-curve__pick" cx={x(index)} cy={y(hit)} r={6} />
      <text
        className="ttl-curve__pick-label"
        x={x(index) + (nearRight ? -10 : 10)}
        y={nearRight ? y(hit) - 10 : y(hit) + 22}
        textAnchor={nearRight ? 'end' : 'start'}
      >
        추천 {label}
      </text>
    </>
  )
}
