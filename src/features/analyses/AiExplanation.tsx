import { ErrorMessage } from '../../components/QueryState'
import { useCreateExplanation, useExplanation } from './queries'

interface Props {
  analysisId: number
  resultId: number
}

/**
 * AI가 쓴 설명 (API 4-6, 4-7). 판정 근거는 위의 추천 영역이 보여 주고, 여기는 쉬운 풀이만 더한다.
 * 덧붙이는 정보라서, 서버에서 꺼져 있거나 상태를 불러오지 못하면 영역을 숨긴다.
 */
export default function AiExplanation({ analysisId, resultId }: Props) {
  const query = useExplanation(analysisId, resultId)
  const create = useCreateExplanation(analysisId, resultId)

  if (!query.data) return null
  const { enabled, explanation } = query.data
  if (!enabled && !explanation) return null

  return (
    <section className="ai-explanation" aria-labelledby="ai-explanation-title" aria-busy={create.isPending}>
      <h2 id="ai-explanation-title" className="section-title">
        AI 설명
      </h2>
      {explanation ? (
        <>
          <p className="ai-explanation__summary">{explanation.summary}</p>
          <dl className="ai-explanation__parts">
            <div>
              <dt>왜 이런 결과가 나왔나요?</dt>
              <dd>{explanation.reasoning}</dd>
            </div>
            <div>
              <dt>적용하기 전에 확인하세요</dt>
              <dd>{explanation.caution}</dd>
            </div>
          </dl>
          <p className="ai-explanation__note">
            AI({explanation.model})가 분석할 때의 기준으로 쓴 글이라 틀릴 수 있어요. 판정과 TTL은 AI가 정하지 않아요.
          </p>
        </>
      ) : (
        <>
          {create.isError ? (
            <ErrorMessage error={create.error} onRetry={() => create.mutate()} />
          ) : (
            <button
              type="button"
              className="button"
              onClick={() => create.mutate()}
              disabled={create.isPending}
              aria-busy={create.isPending}
            >
              {create.isPending ? '설명을 쓰는 중…' : 'AI 설명 만들기'}
            </button>
          )}
          <p className="ai-explanation__note">
            경로 패턴과 요청 수·히트율 같은 집계 값을 Google Gemini로 보내요. 원본 로그는 보내지 않아요. 보낸 내용은
            Google의 제품 개선에 쓰일 수 있어요.
          </p>
        </>
      )}
    </section>
  )
}
