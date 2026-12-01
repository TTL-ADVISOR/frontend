import { useEffect, useRef, useState } from 'react'
import type { CurvePoint } from '../../api/analyses'
import { formatRate, formatSeconds } from './format'
import { exceedsStaleness, exceedsStaleRate, type Recommendation, type RecommendParams } from './recommend'

/**
 * TTL별 곡선. 소개 화면 곡선(features/landing/TtlCurve.tsx)과 같은 모양을 흰 바탕에 그린다:
 * 히트율 선 + 90% 기준선(또는 10% 기준선) + 추천 지점(빨강), 아래에 오래된 응답 비율 선과 상한선.
 * 후보에서 빠진 구간은 회색 빗금 + 앰버 글씨. 글자가 줄어들지 않게 실제 폭에 맞춰 그린다.
 */
const DEFAULT_WIDTH = 640
const LEFT = 40
const RIGHT = 16
const HIT_TOP = 20
const HIT_H = 200
const GAP = 40
const STALE_H = 72
const STALE_TOP = HIT_TOP + HIT_H + GAP
const H = STALE_TOP + STALE_H + 32
/** 눈금 글씨가 겹치지 않는 최소 간격 */
const MIN_TICK_GAP = 40

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

interface Props {
  points: readonly CurvePoint[]
  recommendation: Recommendation
  maxStalenessSec: number | null
  params: RecommendParams
}

export default function CurveChart({ points, recommendation, maxStalenessSec, params }: Props) {
  const [ref, width] = useWidth()
  const plotW = width - LEFT - RIGHT
  const step = points.length > 1 ? plotW / (points.length - 1) : 0
  const x = (i: number) => (points.length > 1 ? LEFT + i * step : LEFT + plotW / 2)
  const hitY = (rate: number) => HIT_TOP + HIT_H * (1 - rate)
  const maxStale = Math.max(params.maxStaleRate * 2, ...points.map((p) => p.staleRate))
  const staleY = (rate: number) => STALE_TOP + STALE_H * (1 - rate / maxStale)
  const labelEvery = step > 0 && step < MIN_TICK_GAP ? Math.ceil(MIN_TICK_GAP / step) : 1
  const path = (y: (point: CurvePoint) => number) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(p)}`).join(' ')

  const byStaleness = points.map((p) => exceedsStaleness(p.ttlSec, maxStalenessSec))
  const byStale = points.map((p) => exceedsStaleRate(p.staleRate, params.maxStaleRate))
  // 후보에서 빠진 점마다 이웃과의 중간까지 빗금을 친다
  const bands = points.flatMap((p, i) => {
    if (!byStaleness[i] && !byStale[i]) return []
    const from = i === 0 ? LEFT : x(i) - step / 2
    const to = i === points.length - 1 ? width - RIGHT : x(i) + step / 2
    return [{ key: p.ttlSec, x: from, width: to - from }]
  })
  const notes = [
    byStale.some(Boolean) && `오래된 응답 ${formatRate(params.maxStaleRate)} 초과`,
    byStaleness.some(Boolean) && '허용 staleness 초과',
  ].filter((note): note is string => Boolean(note))

  const eligibleHits = points.filter((_, i) => !byStaleness[i] && !byStale[i]).map((p) => p.hitRate)
  const pickIndex = points.findIndex((p) => p.ttlSec === recommendation.ttlSec)
  const guide =
    recommendation.verdict === 'CACHE'
      ? {
          value: Math.max(...eligibleHits) * params.kneeRatio,
          label: `최대 히트율의 ${formatRate(params.kneeRatio)}`,
        }
      : { value: params.minHitRate, label: `히트율 ${formatRate(params.minHitRate)}` }

  const first = points[0]
  const last = points[points.length - 1]
  const pickText =
    pickIndex >= 0
      ? `추천 TTL은 ${formatSeconds(points[pickIndex].ttlSec)}(히트율 ${formatRate(points[pickIndex].hitRate)})이다.`
      : '추천 TTL이 없다.'
  const label = `TTL별 히트율과 오래된 응답 비율. ${formatSeconds(first.ttlSec)} ${formatRate(first.hitRate)}에서 ${formatSeconds(last.ttlSec)} ${formatRate(last.hitRate)}까지. ${notes.map((note) => `${note} 구간은 제외.`).join(' ')} ${pickText}`

  return (
    <div ref={ref} className="curve">
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} role="img" aria-label={label}>
        <defs>
          <pattern id="curve-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line className="curve__hatch" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
        {bands.map((band) => (
          <g key={band.key}>
            <rect fill="url(#curve-hatch)" x={band.x} y={HIT_TOP} width={band.width} height={HIT_H} />
            <rect fill="url(#curve-hatch)" x={band.x} y={STALE_TOP} width={band.width} height={STALE_H} />
          </g>
        ))}

        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line className="curve__grid" x1={LEFT} x2={width - RIGHT} y1={hitY(v)} y2={hitY(v)} />
            <text className="curve__tick" x={LEFT - 8} y={hitY(v) + 4} textAnchor="end">
              {v * 100}%
            </text>
          </g>
        ))}
        {[0, maxStale].map((v) => (
          <g key={v}>
            <line className="curve__grid" x1={LEFT} x2={width - RIGHT} y1={staleY(v)} y2={staleY(v)} />
            <text className="curve__tick" x={LEFT - 8} y={staleY(v) + 4} textAnchor="end">
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}
        <text className="curve__title" x={LEFT} y={HIT_TOP - 8}>
          예상 히트율
        </text>
        <text className="curve__title" x={LEFT} y={STALE_TOP - 8}>
          오래된 응답
        </text>
        {points.map((p, i) =>
          (points.length - 1 - i) % labelEvery === 0 ? (
            <text key={p.ttlSec} className="curve__tick" x={x(i)} y={H - 12} textAnchor="middle">
              {formatSeconds(p.ttlSec)}
            </text>
          ) : null,
        )}
        {notes.map((note, i) => (
          <text
            key={note}
            className="curve__note curve__note--warn"
            x={width - RIGHT - 6}
            y={HIT_TOP + HIT_H - 8 - i * 16}
            textAnchor="end"
          >
            {note}
          </text>
        ))}

        <line className="curve__guide" x1={LEFT} x2={width - RIGHT} y1={hitY(guide.value)} y2={hitY(guide.value)} />
        <text className="curve__note" x={LEFT + 6} y={hitY(guide.value) - 6}>
          {guide.label}
        </text>
        <line
          className="curve__guide"
          x1={LEFT}
          x2={width - RIGHT}
          y1={staleY(params.maxStaleRate)}
          y2={staleY(params.maxStaleRate)}
        />
        <text className="curve__note" x={LEFT + 6} y={staleY(params.maxStaleRate) - 6}>
          상한 {formatRate(params.maxStaleRate)}
        </text>

        <path className="curve__line" d={path((p) => hitY(p.hitRate))} />
        <path className="curve__line curve__line--stale" d={path((p) => staleY(p.staleRate))} />
        {points.map((p, i) => (
          <g key={p.ttlSec}>
            <circle className="curve__dot" cx={x(i)} cy={hitY(p.hitRate)} r={3} />
            <circle className="curve__dot" cx={x(i)} cy={staleY(p.staleRate)} r={2.5} />
          </g>
        ))}

        {pickIndex >= 0 && (
          <Pick
            x={x(pickIndex)}
            y={hitY(points[pickIndex].hitRate)}
            nearRight={x(pickIndex) > width - 100}
            label={formatSeconds(points[pickIndex].ttlSec)}
          />
        )}
      </svg>
    </div>
  )
}

/** 추천 지점: 빨간 점과 세로 점선. 글씨는 점 오른쪽 아래, 오른쪽 끝 가까이면 왼쪽 위 (소개 화면과 같다) */
function Pick({ x, y, nearRight, label }: { x: number; y: number; nearRight: boolean; label: string }) {
  return (
    <>
      <line className="curve__pick-rule" x1={x} x2={x} y1={y} y2={HIT_TOP + HIT_H} />
      <circle className="curve__pick" cx={x} cy={y} r={6} />
      <text
        className="curve__pick-label"
        x={x + (nearRight ? -10 : 10)}
        y={nearRight ? y - 10 : y + 22}
        textAnchor={nearRight ? 'end' : 'start'}
      >
        추천 {label}
      </text>
    </>
  )
}
