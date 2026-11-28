import { useEffect, useRef, useState } from 'react'
import TtlCurve from './TtlCurve'
import { DEFAULT_ENDPOINT, EXAMPLES, reasonOf, rowOf, VERDICT_LABELS, type Verdict } from './examples'

/**
 * 마우스가 행 위에 이만큼 머물러야 오른쪽을 바꾼다.
 * 표에서 오른쪽 설명으로 비스듬히 지나갈 때 사이의 다른 행이 잡히지 않게 한다.
 */
const HOVER_DELAY_MS = 120

/** 설명 칸 높이를 가장 긴 설명에 맞춰 두려고 모든 설명을 보이지 않게 겹쳐 둔다 (행을 바꿔도 화면이 흔들리지 않는다) */
const REASONS = EXAMPLES.map(reasonOf)

const count = (verdict: Verdict) => EXAMPLES.filter((example) => example.verdict === verdict).length

/**
 * 첫 화면 결과 예시 창: 왼쪽 엔드포인트 표, 오른쪽에 고른 엔드포인트의 판정·근거·곡선.
 * 행에 마우스를 올리거나(잠깐 머물면) 엔드포인트를 누르거나 키보드로 옮기면 오른쪽이 그 행으로 바뀐다.
 * 고른 행은 마우스가 떠나도 그대로 남는다.
 */
export default function ResultDemo() {
  const [selected, setSelected] = useState(DEFAULT_ENDPOINT)
  // 처음 그릴 때만 곡선을 천천히 긋고, 사용자가 행을 바꾼 뒤로는 빠르게 긋는다
  const [changed, setChanged] = useState(false)
  const hoverTimer = useRef<number | undefined>(undefined)
  const example = EXAMPLES.find((item) => item.endpoint === selected)!

  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  function select(endpoint: string) {
    window.clearTimeout(hoverTimer.current)
    if (endpoint === selected) return
    setSelected(endpoint)
    setChanged(true)
  }

  function hoverStart(endpoint: string) {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => select(endpoint), HOVER_DELAY_MS)
  }

  function hoverEnd() {
    window.clearTimeout(hoverTimer.current)
  }

  return (
    <figure className="demo">
      <figcaption className="demo__bar">
        <span>예시 데이터</span>
        <span>엔드포인트 {EXAMPLES.length}개 · 행을 골라 보세요</span>
      </figcaption>
      <div className="demo__body">
        <div className="demo__list">
          <table className="demo__table">
            <caption className="sr-only">
              결과 예시 · 엔드포인트마다 판정과 추천 TTL. 엔드포인트를 누르면 근거가 바뀐다
            </caption>
            <thead>
              <tr>
                <th scope="col">엔드포인트</th>
                <th scope="col">추천 TTL</th>
                <th scope="col">예상 히트율</th>
                <th scope="col">오래된 응답</th>
              </tr>
            </thead>
            <tbody>
              {EXAMPLES.map((item) => {
                const row = rowOf(item)
                const isSelected = item.endpoint === selected
                return (
                  <tr
                    key={item.endpoint}
                    className={isSelected ? 'demo__open' : undefined}
                    onMouseEnter={() => hoverStart(item.endpoint)}
                    onMouseLeave={hoverEnd}
                    onClick={() => select(item.endpoint)}
                  >
                    <th scope="row">
                      <button
                        type="button"
                        className="demo__row-button"
                        aria-pressed={isSelected}
                        aria-controls="demo-detail"
                        onFocus={() => select(item.endpoint)}
                      >
                        <code>{item.endpoint}</code>
                      </button>
                    </th>
                    <td>
                      {row.ttl ? (
                        <strong className="demo__ttl">{row.ttl}</strong>
                      ) : (
                        <span className="demo__verdict">{VERDICT_LABELS[item.verdict]}</span>
                      )}
                    </td>
                    <td>{row.hit}</td>
                    <td>{row.stale}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="demo__summary">
            캐시 추천 {count('cache')} · 캐시 비추천 {count('dont')} · 데이터 부족 {count('insufficient')}
          </p>
        </div>
        <div className="demo__detail" id="demo-detail" aria-live="polite">
          <p className="demo__endpoint">
            <code>{example.endpoint}</code>
          </p>
          <p className="demo__pick">
            {example.verdict === 'cache' ? (
              <>
                <span className="demo__pick-label">추천 TTL</span>
                <strong className="demo__pick-value">{example.curve[example.pick].label}</strong>
              </>
            ) : (
              <>
                <span className="demo__pick-label">판정</span>
                <strong className="demo__pick-value demo__pick-value--muted">{VERDICT_LABELS[example.verdict]}</strong>
              </>
            )}
          </p>
          <div className="demo__reason-box">
            <p className="demo__reason">{reasonOf(example)}</p>
            {REASONS.map((reason) => (
              <p key={reason} className="demo__reason demo__reason--sizer" aria-hidden="true">
                {reason}
              </p>
            ))}
          </div>
          <TtlCurve key={example.endpoint} example={example} quick={changed} />
        </div>
      </div>
    </figure>
  )
}
