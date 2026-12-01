import { useId, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { UNKNOWN_ERROR_MESSAGE } from '../../api/messages'
import { isInProgress, type UploadSummary } from '../../api/uploads'
import Icon from '../../components/Icon'
import { formatDateTime } from '../../lib/format'
import { formatCount } from './format'
import { useRunAnalysis } from './queries'

interface Props {
  projectId: number
  uploads: UploadSummary[]
  /** 처음 고를 업로드: 주소의 ?upload=, 없으면 가장 최근 분석의 업로드 */
  preferredUploadId: number | undefined
  /** 가장 최근 분석이 진행 중이면 끝날 때까지 실행을 막는다 */
  running: boolean
  /** 분석 결과가 이미 있으면 "다시 분석"이고 주요 버튼이 아니다 */
  hasResult: boolean
  onStarted: (analysisId: number) => void
}

/**
 * 분석 실행 줄: 분석할 로그(처리가 끝난 업로드)를 고르고 실행한다.
 * 고를 로그가 없거나 분석이 진행 중이면 버튼을 끄고 이유를 보여 준다.
 */
export default function RunAnalysis({ projectId, uploads, preferredUploadId, running, hasResult, onStarted }: Props) {
  const selectId = useId()
  const run = useRunAnalysis(projectId)
  const parsed = uploads.filter((upload) => upload.status === 'PARSED')
  const [chosenId, setChosenId] = useState<number>()
  const fallbackId = parsed.some((upload) => upload.id === preferredUploadId) ? preferredUploadId : parsed[0]?.id
  const uploadId = parsed.some((upload) => upload.id === chosenId) ? chosenId : fallbackId
  const logsPath = `/projects/${projectId}/logs`

  if (parsed.length === 0) {
    const processing = uploads.some((upload) => isInProgress(upload.status))
    return (
      <p className="next-step" role="status">
        {processing ? (
          '로그를 처리하고 있어요. 처리가 끝나면 분석할 수 있어요.'
        ) : (
          <span>
            분석할 로그가 없어요. 먼저 <Link to={logsPath}>로그를 올려 주세요</Link>.
          </span>
        )}
      </p>
    )
  }

  const busy = run.isPending || running
  const start = () => {
    if (uploadId === undefined || busy) return
    run.mutate(uploadId, { onSuccess: (accepted) => onStarted(accepted.id) })
  }

  return (
    <section className="run-analysis" aria-label="분석 실행">
      <div className="run-analysis__row">
        <div className="run-analysis__source">
          {parsed.length > 1 ? (
            <>
              <label htmlFor={selectId} className="run-analysis__label">
                분석할 로그
              </label>
              <select
                id={selectId}
                className="input run-analysis__select"
                value={uploadId}
                onChange={(event) => setChosenId(Number(event.target.value))}
              >
                {parsed.map((upload) => (
                  <option key={upload.id} value={upload.id}>
                    {optionLabel(upload)}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p className="run-analysis__single">
              <span className="run-analysis__label">분석할 로그</span>
              <span className="run-analysis__file">{optionLabel(parsed[0])}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          className={hasResult ? 'button' : 'button button--primary'}
          onClick={start}
          disabled={busy}
          aria-busy={busy}
        >
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? '분석 중…' : hasResult ? '다시 분석' : '분석 실행'}
        </button>
      </div>
      <p className="run-analysis__hint">
        정책에 적은 패턴과 허용 staleness, 기본 기준(TTL 후보 12개, 오래된 응답 1% 이하, 최대 히트율의 90%)으로
        계산해요.
      </p>
      {run.isError && (
        <p role="alert" className="next-step next-step--error">
          <Icon name="alert" />
          <span>{run.error instanceof ApiError ? run.error.message : UNKNOWN_ERROR_MESSAGE}</span>
        </p>
      )}
    </section>
  )
}

function optionLabel(upload: UploadSummary): string {
  const lines = upload.totalLines === null ? '' : ` · ${formatCount(upload.totalLines)}줄`
  return `${upload.filename} · ${formatDateTime(upload.createdAt)}에 올림${lines}`
}
