import { useState } from 'react'
import type { ExportFormat, ExportVerdict } from '../../api/analyses'
import CodeBlock from '../../components/CodeBlock'
import { ErrorMessage, Loading } from '../../components/QueryState'
import { useExport } from './queries'

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'yaml', label: 'YAML' },
  { value: 'json', label: 'JSON' },
]

/** 글을 파일로 내려받는다 */
function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/** 추천 설정 내보내기 (API 4-5): 미리 보고, 복사하거나 내려받는다 */
export default function ConfigExport({ analysisId }: { analysisId: number }) {
  const [format, setFormat] = useState<ExportFormat>('yaml')
  const [verdict, setVerdict] = useState<ExportVerdict>('CACHE')
  const result = useExport(analysisId, format, verdict)
  const text = result.data

  return (
    <section className="stack config-export" aria-labelledby="export-title">
      <h2 id="export-title" className="section-title">
        설정 내보내기
      </h2>
      <div className="config-export__options">
        <div className="segmented" role="group" aria-label="형식">
          {FORMATS.map((item) => (
            <button
              key={item.value}
              type="button"
              className="segmented__item"
              aria-pressed={format === item.value}
              onClick={() => setFormat(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="config-export__check">
          <input
            type="checkbox"
            checked={verdict === 'ALL'}
            onChange={(event) => setVerdict(event.target.checked ? 'ALL' : 'CACHE')}
          />
          캐시하지 않는 엔드포인트도 사유와 함께
        </label>
        <button
          type="button"
          className="button button--primary config-export__download"
          disabled={text === undefined}
          onClick={() =>
            download(
              `ttl-advisor-analysis-${analysisId}.${format}`,
              text!,
              format === 'json' ? 'application/json' : 'application/x-yaml',
            )
          }
        >
          내려받기
        </button>
      </div>
      {result.isError ? (
        <ErrorMessage error={result.error} onRetry={() => result.refetch()} />
      ) : text === undefined ? (
        <Loading label="설정을 불러오는 중…" />
      ) : (
        <CodeBlock code={text} label="추천 설정" />
      )}
    </section>
  )
}
