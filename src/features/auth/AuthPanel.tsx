import BrandMark from '../../components/BrandMark'
import Icon from '../../components/Icon'
import { RECOMMENDED, RECOMMENDED_SECONDS, SAMPLE } from '../landing/sample'

/**
 * 그림 속 액세스 로그. 소개 화면 예시(GET /products/:id, 추천 1분)로 이어지는 요청들이다.
 * 좁은 면에서도 경로가 보이도록 method·path를 앞에 둔다 (JSON Lines는 필드 순서를 따지지 않는다).
 */
const LOG = [
  ['GET', '/products/123?lang=ko', 200, 42],
  ['GET', '/categories', 200, 18],
  ['GET', '/products/98', 200, 39],
  ['GET', '/users/7/cart', 200, 27],
  ['GET', '/products/123', 200, 40],
  ['PUT', '/products/123', 204, 65],
  ['GET', '/products/4417', 200, 44],
  ['GET', '/banners', 200, 12],
  ['GET', '/products/123?lang=en', 200, 41],
  ['GET', '/search?q=shoes', 200, 88],
] as const

const ENDPOINT = 'GET /products/:id'
// 결과 한 줄(GET /products/:id)로 묶이는 요청만 밝게 보인다
const GROUPED = /^\/products\/\d+/

const LINES = LOG.map(([method, path, status, latencyMs], i) => {
  const ts = `2026-11-23T10:00:${String(i * 3).padStart(2, '0')}.${String((123 + i * 137) % 1000).padStart(3, '0')}Z`
  return {
    head: `{"method":"${method}","path":"`,
    path,
    tail: `","status":${status},"latencyMs":${latencyMs},"ts":"${ts}"}`,
    grouped: method === 'GET' && GROUPED.test(path),
  }
})

/**
 * 로그인·회원가입 오른쪽 면: 액세스 로그가 위에서 천천히 흘러내려 와 결과 한 줄(엔드포인트 → 추천 TTL)이 되는 그림.
 * 글은 제목 한 줄과 기준 한 줄만 둔다. 서비스 소개 문장은 폼 위 부제목에 있다.
 * 로고 마크는 제목 위에 작게 두어 그림과 한 덩어리로 세로 가운데에 모은다.
 * 흐르는 움직임은 동작 줄이기 설정이면 멈춘다. 빨강은 로고와 추천 TTL에만 쓴다.
 */
export default function AuthPanel() {
  const rec = SAMPLE[RECOMMENDED]
  return (
    <aside className="auth-panel" aria-labelledby="auth-panel-title">
      <div className="auth-panel__body">
        <BrandMark className="auth-panel__mark" />
        <h2 id="auth-panel-title" className="auth-panel__title">
          캐시 TTL, 감 말고 로그로
        </h2>
        <p className="auth-panel__lead">히트율은 높게, 오래된 응답은 1% 이하로</p>

        <div className="log-flow">
          <div className="log-flow__window" aria-hidden="true">
            {/* 같은 줄을 두 번 이어 붙여 끊김 없이 흐르게 한다 */}
            <div className="log-flow__lines">
              {[...LINES, ...LINES].map((line, i) => (
                <code key={i} className={line.grouped ? 'log-flow__line log-flow__line--grouped' : 'log-flow__line'}>
                  {line.head}
                  <span className="log-flow__path">{line.path}</span>
                  {line.tail}
                </code>
              ))}
            </div>
          </div>
          <Icon name="arrowDown" className="log-flow__arrow" />
          <p className="log-flow__result">
            <code className="log-flow__endpoint">{ENDPOINT}</code>
            <span className="sr-only">추천 TTL</span>
            <strong className="log-flow__ttl">{rec.label}</strong>
          </p>
          <p className="log-flow__meta">
            {RECOMMENDED_SECONDS}초 · 예상 히트율 {rec.hit}% · 오래된 응답 {rec.stale}%
          </p>
        </div>
      </div>
    </aside>
  )
}
