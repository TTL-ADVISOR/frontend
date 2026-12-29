import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { ProjectSummary } from '../api/projects'
import type { UploadSummary } from '../api/uploads'
import { analysisHandlers, type AnalysisMockOptions } from '../mocks/analysisHandlers'
import { server } from '../test/server'
import { renderRoute } from '../test/render'

const upload = (over: Partial<UploadSummary> = {}): UploadSummary => ({
  id: 12,
  projectId: 1,
  filename: 'access-1123.jsonl',
  status: 'PARSED',
  processedLines: 336910,
  totalLines: 336910,
  errorLines: 630,
  rangeStart: '2026-11-22T09:00:00.000Z',
  rangeEnd: '2026-11-22T19:00:00.000Z',
  failureReason: null,
  createdAt: '2026-11-23T10:01:00.000Z',
  ...over,
})

/** 프로젝트 1과 업로드 목록, 분석 API 목을 건다. 분석을 새로 실행하면 프로젝트의 가장 최근 분석이 바뀐다 */
function setup({
  uploads = [upload()],
  latestAnalysisId = null,
  analyses = {},
}: {
  uploads?: UploadSummary[]
  latestAnalysisId?: number | null
  analyses?: AnalysisMockOptions
}) {
  let latest = latestAnalysisId
  const project = (): ProjectSummary => ({
    id: 1,
    name: '상품 API',
    createdAt: '2026-11-21T09:00:00.000Z',
    uploadCount: uploads.length,
    latestAnalysisId: latest,
  })
  server.use(
    http.get('/api/projects', () => HttpResponse.json([project()])),
    http.get('/api/projects/1', () => HttpResponse.json(project())),
    http.get('/api/projects/1/uploads', () => HttpResponse.json(uploads)),
    ...analysisHandlers({
      ...analyses,
      onCreated: (run) => {
        latest = run.id
      },
    }),
  )
}

const done = { runs: [{ id: 7, uploadId: 12, pollsUntilFinished: 0, outcome: 'DONE' as const }] }

const tableRows = () =>
  within(screen.getByRole('table', { name: '엔드포인트별 분석 결과' }))
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent)

describe('분석 대시보드', () => {
  it('끝난 분석의 요약 숫자와 엔드포인트 표를 요청 수가 많은 순으로 보여 준다', async () => {
    setup({ latestAnalysisId: 7, analyses: done })
    renderRoute('/projects/1/analysis')

    const summary = (await screen.findByText('분석한 요청')).closest('dl')
    expect(summary).toHaveAttribute('aria-label', '분석 요약')
    const value = (label: string) => within(summary!).getByText(label).nextElementSibling
    expect(value('분석한 요청')).toHaveTextContent('336,280')
    expect(value('캐시 추천')).toHaveTextContent('4 / 엔드포인트 7개')
    expect(value('전체 예상 히트율')).toHaveTextContent('69%')
    expect(value('아끼는 백엔드 응답 시간')).toHaveTextContent('3시간 42분')
    // 로그 기간이 짧아 뺀 TTL 후보를 알려 준다
    expect(screen.getByText(/로그 기간이 10시간이라 그 절반을 넘는 TTL 후보 6시간·1일은 빼고/)).toBeInTheDocument()

    expect(tableRows()).toEqual([
      'GET /products/:id',
      'GET /products',
      'GET /categories',
      'GET /users/:id/cart',
      'GET /orders/:id',
      'GET /banners',
      'GET /search',
    ])
    const first = screen.getByRole('rowheader', { name: 'GET /products/:id' }).closest('tr')!
    // 추천 TTL은 사람이 읽는 길이와 초를 함께, 캐시하지 않는 행은 그 자리에 판정을 쓴다
    expect(first).toHaveTextContent('1분60초')
    expect(screen.getByRole('rowheader', { name: 'GET /users/:id/cart' }).closest('tr')).toHaveTextContent(
      '캐시 비추천',
    )
    expect(screen.getByRole('columnheader', { name: /요청 수/ })).toHaveAttribute('aria-sort', 'descending')
  })

  it('열 머리를 눌러 정렬하고, 판정과 경로로 거른다', async () => {
    setup({ latestAnalysisId: 7, analyses: done })
    renderRoute('/projects/1/analysis')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '추천 TTL' }))
    expect(screen.getByRole('columnheader', { name: /추천 TTL/ })).toHaveAttribute('aria-sort', 'descending')
    expect(tableRows().slice(0, 2)).toEqual(['GET /banners', 'GET /categories'])
    await user.click(screen.getByRole('button', { name: /추천 TTL/ }))
    expect(screen.getByRole('columnheader', { name: /추천 TTL/ })).toHaveAttribute('aria-sort', 'ascending')
    expect(tableRows().slice(0, 2)).toEqual(['GET /products', 'GET /products/:id'])

    const filters = screen.getByRole('group', { name: '판정으로 거르기' })
    await user.click(within(filters).getByRole('button', { name: /캐시 비추천/ }))
    expect(within(filters).getByRole('button', { name: /캐시 비추천/ })).toHaveAttribute('aria-pressed', 'true')
    expect(tableRows()).toEqual(['GET /users/:id/cart', 'GET /orders/:id'])

    await user.click(within(filters).getByRole('button', { name: /전체/ }))
    await user.type(screen.getByRole('searchbox', { name: '엔드포인트 검색' }), 'products')
    expect(tableRows()).toEqual(['GET /products', 'GET /products/:id'])

    await user.type(screen.getByRole('searchbox', { name: '엔드포인트 검색' }), '/nothing')
    expect(screen.getByText('조건에 맞는 엔드포인트가 없어요.')).toBeInTheDocument()
  })

  it('분석을 실행하면 진행 상태를 폴링하다가 끝나면 결과와 알림을 보여 준다', async () => {
    setup({ analyses: { nextId: 8, newRun: { pollsUntilFinished: 2, outcome: 'DONE' } } })
    renderRoute('/projects/1/analysis')
    const user = userEvent.setup()

    expect(await screen.findByText('아직 분석하지 않았어요')).toBeInTheDocument()
    // 처리가 끝난 업로드가 하나면 고르는 칸 없이 파일 이름만 보여 준다
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '분석 실행' }))

    expect(await screen.findByRole('progressbar', { name: '분석 중' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '분석 중…' })).toBeDisabled()

    expect(await screen.findByRole('table', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 분석' })).toBeEnabled()
    expect(within(screen.getByRole('region', { name: '알림' })).getByText('분석을 마쳤어요.')).toBeInTheDocument()
  })

  it('실패한 분석은 사유를 보여 주고 다시 실행할 수 있다', async () => {
    setup({
      latestAnalysisId: 9,
      analyses: {
        runs: [{ id: 9, uploadId: 12, pollsUntilFinished: 0, outcome: 'FAILED', failureReason: '중단되었습니다.' }],
      },
    })
    renderRoute('/projects/1/analysis')

    expect(await screen.findByRole('alert')).toHaveTextContent('분석하지 못했어요. 중단되었습니다.')
    expect(screen.getByRole('button', { name: '분석 실행' })).toBeEnabled()
  })

  it('로그가 여럿이면 분석할 로그를 고르고, 주소의 ?upload=를 먼저 고른다', async () => {
    let requested: string | undefined
    setup({
      uploads: [upload(), upload({ id: 11, filename: 'access-1122.jsonl' }), upload({ id: 10, status: 'FAILED' })],
    })
    server.use(
      http.post('/api/uploads/:uploadId/analyses', ({ params }) => {
        requested = params.uploadId as string
        return HttpResponse.json(
          { code: 'UPLOAD_NOT_PARSED', message: '파싱이 끝난 업로드만 분석할 수 있습니다.', details: {} },
          { status: 409 },
        )
      }),
    )
    renderRoute('/projects/1/analysis?upload=11')
    const user = userEvent.setup()

    const select = await screen.findByRole('combobox', { name: '분석할 로그' })
    // 실패한 업로드는 고를 수 없다
    expect(within(select).getAllByRole('option')).toHaveLength(2)
    expect(select).toHaveDisplayValue(/access-1122\.jsonl/)
    await user.click(screen.getByRole('button', { name: '분석 실행' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('처리가 끝난 업로드만 분석할 수 있어요.')
    expect(requested).toBe('11')
  })

  it('분석할 로그가 없으면 버튼 대신 이유를 보여 준다', async () => {
    setup({ uploads: [upload({ status: 'PARSING', totalLines: null })] })
    const { unmount } = renderRoute('/projects/1/analysis')
    expect(await screen.findByText('로그를 처리하고 있어요. 처리가 끝나면 분석할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '분석 실행' })).not.toBeInTheDocument()
    unmount()

    setup({ uploads: [] })
    renderRoute('/projects/1/analysis')
    expect(await screen.findByRole('link', { name: '로그를 올려 주세요' })).toHaveAttribute('href', '/projects/1/logs')
  })
})

describe('엔드포인트 상세', () => {
  const open = (resultId: number) => {
    setup({ latestAnalysisId: 7, analyses: done })
    return renderRoute(`/projects/1/analysis/7/endpoints/${resultId}`)
  }

  it('표에서 엔드포인트를 누르면 추천과 근거, 곡선, TTL별 값을 보여 준다', async () => {
    setup({ latestAnalysisId: 7, analyses: done })
    const { router } = renderRoute('/projects/1/analysis')

    await userEvent.click(await screen.findByRole('link', { name: 'GET /products/:id' }))

    expect(router.state.location.pathname).toBe('/projects/1/analysis/7/endpoints/31')
    const pick = await screen.findByRole('region', { name: '추천' })
    expect(pick).toHaveTextContent('추천 TTL1분60초')
    expect(pick).toHaveTextContent('TTL 60초에서 최대 히트율 77%의 90%에 도달')
    expect(screen.getByRole('img', { name: /추천 TTL은 1분\(히트율 74%\)/ })).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'TTL별 값' })).getAllByRole('rowheader')).toHaveLength(10)
    const crumbs = screen.getByRole('navigation', { name: '현재 위치' })
    expect(within(crumbs).getByRole('link', { name: '분석' })).toHaveAttribute('href', '/projects/1/analysis')
  })

  it('허용 staleness를 바꾸면 서버를 다시 부르지 않고 추천을 다시 계산하고, 되돌릴 수 있다', async () => {
    let calls = 0
    open(31)
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/analyses/')) calls += 1
    })
    const slider = await screen.findByRole('slider', { name: '허용 staleness' })
    expect(slider).toHaveAttribute('aria-valuetext', '제한 없음')
    const before = calls

    // 눈금: 1초, 5초, 10초, 30초, … → 30초
    fireEvent.change(slider, { target: { value: '3' } })

    const pick = screen.getByRole('region', { name: '추천' })
    expect(pick).toHaveTextContent('추천 TTL30초')
    expect(pick).toHaveTextContent('TTL 30초에서 최대 히트율 55%의 90%에 도달')
    expect(screen.getAllByText('허용 staleness 초과').length).toBeGreaterThan(0)
    expect(calls).toBe(before)
    server.events.removeAllListeners()

    await userEvent.click(screen.getByRole('button', { name: '분석 값(제한 없음)으로 되돌리기' }))
    expect(pick).toHaveTextContent('추천 TTL1분60초')
  })

  it('데이터가 부족하면 곡선 대신 이유를 보여 준다', async () => {
    open(37)
    expect(await screen.findByRole('region', { name: '추천' })).toHaveTextContent('데이터 부족')
    expect(screen.getByText('곡선을 그리지 않았어요')).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })

  it('없는 결과면 오류를 보여 준다', async () => {
    open(999)
    expect(await screen.findByRole('alert')).toHaveTextContent('엔드포인트 결과를 찾을 수 없어요.')
  })
})

describe('AI 설명', () => {
  const open = (ai: AnalysisMockOptions['ai'] = {}) => {
    setup({ latestAnalysisId: 7, analyses: { ...done, ai } })
    return renderRoute('/projects/1/analysis/7/endpoints/31')
  }

  it('버튼을 눌러야 만들고, 보내는 값과 AI가 쓴 글임을 알린다', async () => {
    let posts = 0
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') posts += 1
    })
    open()
    const region = await screen.findByRole('region', { name: 'AI 설명' })
    expect(region).toHaveTextContent('원본 로그는 보내지 않아요')
    expect(posts).toBe(0)

    await userEvent.click(within(region).getByRole('button', { name: 'AI 설명 만들기' }))

    expect(await within(region).findByText('이 경로는 응답을 잠깐 저장해 두면 효과가 커요.')).toBeInTheDocument()
    expect(region).toHaveTextContent('AI(gemini-3.8-flash)가')
    expect(within(region).queryByRole('button')).not.toBeInTheDocument()
    expect(posts).toBe(1)
  })

  it('실패하면 이유와 다시 시도를 보여 주고 추천은 그대로 둔다', async () => {
    open({ createError: { status: 429, code: 'AI_RATE_LIMITED' } })
    await userEvent.click(await screen.findByRole('button', { name: 'AI 설명 만들기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('AI 사용량 한도에 도달했어요')
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '추천' })).toHaveTextContent('추천 TTL')
  })

  it('서버에서 꺼져 있으면 영역을 숨긴다', async () => {
    let checked = false
    server.events.on('response:mocked', ({ request }) => {
      if (request.url.endsWith('/explanation')) checked = true
    })
    open({ enabled: false })
    await screen.findByRole('region', { name: '추천' })
    await vi.waitFor(() => expect(checked).toBe(true))

    expect(screen.queryByRole('region', { name: 'AI 설명' })).not.toBeInTheDocument()
  })
})

describe('설정 내보내기', () => {
  const code = () => screen.getByLabelText('추천 설정', { selector: 'pre' })

  it('추천 설정을 YAML로 보여 주고, 형식과 범위를 바꾸면 다시 받는다', async () => {
    setup({ latestAnalysisId: 7, analyses: done })
    renderRoute('/projects/1/analysis')
    const user = userEvent.setup()

    expect(await screen.findByLabelText('추천 설정', { selector: 'pre' })).toHaveTextContent('"GET /products/:id": 60')
    expect(code()).not.toHaveTextContent('DONT_CACHE')

    await user.click(screen.getByRole('checkbox', { name: /사유와 함께/ }))
    expect(await screen.findByText(/# "GET \/users\/:id\/cart": DONT_CACHE/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'JSON' }))
    expect(await screen.findByText(/"_reasons"/)).toBeInTheDocument()
    expect(JSON.parse(code().textContent!).cache.ttl['GET /users/:id/cart']).toBeNull()
  })

  it('복사하고 파일로 내려받는다', async () => {
    setup({ latestAnalysisId: 7, analyses: done })
    renderRoute('/projects/1/analysis')
    const user = userEvent.setup()
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:test')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() })
    let filename = ''
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download
    })

    await screen.findByLabelText('추천 설정', { selector: 'pre' })
    await user.click(screen.getByRole('button', { name: '추천 설정 복사' }))
    expect(await navigator.clipboard.readText()).toContain('"GET /products/:id": 60')

    await user.click(screen.getByRole('button', { name: '내려받기' }))
    expect(filename).toBe('ttl-advisor-analysis-7.yaml')
    expect(await createObjectURL.mock.calls[0][0].text()).toContain('# TTL Advisor analysis #7')
    click.mockRestore()
  })
})
