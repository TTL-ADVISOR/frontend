import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Policy, PolicyInput } from '../api/policies'
import type { ProjectSummary } from '../api/projects'
import { renderRoute } from '../test/render'
import { server } from '../test/server'

const project: ProjectSummary = {
  id: 1,
  name: '상품 API',
  createdAt: '2026-11-23T10:00:00.000Z',
  uploadCount: 2,
  latestAnalysisId: 7,
}

const stored: Policy[] = [
  { id: 3, method: 'GET', pattern: '/products/:id', maxStalenessSec: 60, isCustomPattern: false },
  { id: 4, method: 'GET', pattern: '/posts/:slug', maxStalenessSec: null, isCustomPattern: true },
]

/**
 * 정책 API(B8) 목: API.md 3-1, 3-2 명세대로 저장하면 전체를 바꾸고 새 id를 붙여 돌려준다.
 * 받은 요청 본문을 puts에 모은다.
 */
function mockPolicies({ policies = stored, over = {} }: { policies?: Policy[]; over?: Partial<ProjectSummary> } = {}) {
  const puts: PolicyInput[][] = []
  let current = policies
  server.use(
    http.get('/api/projects/1', () => HttpResponse.json({ ...project, ...over })),
    http.get('/api/projects/1/policies', () => HttpResponse.json(current)),
    http.put('/api/projects/1/policies', async ({ request }) => {
      const body = (await request.json()) as PolicyInput[]
      puts.push(body)
      current = body.map((policy, index) => ({ id: 100 + index, ...policy }))
      return HttpResponse.json(current)
    }),
  )
  return puts
}

async function renderPolicies() {
  const result = renderRoute('/projects/1/policies')
  await screen.findByRole('table')
  return result
}

const save = () => screen.getByRole('button', { name: '저장' })
const staleness = (name: string) => screen.getByLabelText(`${name} 허용 staleness (초)`)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('정책', () => {
  it('사이드바 메뉴로 들어오고, 자동 패턴은 staleness만·커스텀 패턴은 경로까지 고칠 수 있다', async () => {
    mockPolicies()
    await renderPolicies()

    expect(screen.getByRole('link', { name: '정책' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('navigation', { name: '현재 위치' })).toHaveTextContent('정책')

    const [auto, custom] = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(within(auto).getByText('/products/:id')).toBeInTheDocument()
    expect(within(auto).queryByRole('textbox', { name: /패턴/ })).not.toBeInTheDocument()
    expect(within(auto).getByText('자동')).toBeInTheDocument()
    expect(staleness('GET /products/:id')).toHaveValue('60')
    expect(within(auto).getByText('1분')).toBeInTheDocument()

    expect(within(custom).getByRole('textbox', { name: '패턴 (2번째 줄)' })).toHaveValue('/posts/:slug')
    expect(within(custom).getByText('커스텀')).toBeInTheDocument()
    expect(staleness('GET /posts/:slug')).toHaveValue('')
    expect(staleness('GET /posts/:slug')).toHaveAttribute('placeholder', '제한 없음')

    // 바꾼 내용이 없으면 저장 줄이 없다
    expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument()
  })

  it('저장하면 전체를 PUT으로 바꾸고, 다시 분석해야 반영된다고 알린다', async () => {
    const puts = mockPolicies()
    await renderPolicies()

    await userEvent.clear(staleness('GET /products/:id'))
    await userEvent.type(staleness('GET /products/:id'), '300')
    expect(screen.getByText('5분')).toBeInTheDocument()
    expect(screen.getByText('저장하지 않은 변경이 있어요. 저장해야 분석에 쓰여요.')).toBeInTheDocument()
    await userEvent.click(save())

    const next = await screen.findByRole('status')
    expect(next).toHaveTextContent('저장했어요. 바꾼 정책은 다시 분석해야 결과에 반영돼요.')
    // 누른 저장 버튼이 사라져서 포커스가 안내로 간다
    expect(next).toHaveFocus()
    expect(within(next).getByRole('link', { name: '다시 분석하기' })).toHaveAttribute('href', '/projects/1/analysis')
    expect(puts).toEqual([
      [
        { method: 'GET', pattern: '/products/:id', maxStalenessSec: 300, isCustomPattern: false },
        { method: 'GET', pattern: '/posts/:slug', maxStalenessSec: null, isCustomPattern: true },
      ],
    ])
    expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument()
  })

  it('분석한 적이 없으면 분석으로, 로그도 없으면 로그 올리기로 이끈다', async () => {
    mockPolicies({ over: { latestAnalysisId: null, uploadCount: 0 } })
    await renderPolicies()

    await userEvent.type(staleness('GET /posts/:slug'), '10')
    await userEvent.click(save())

    const next = await screen.findByRole('status')
    expect(next).toHaveTextContent('저장했어요. 로그를 올리고 분석하면 이 정책이 쓰여요.')
    expect(within(next).getByRole('link', { name: '로그 올리기' })).toHaveAttribute('href', '/projects/1/logs')
  })

  it('커스텀 패턴을 더하면 그 칸으로 포커스가 가고, 형식 오류는 칸을 벗어날 때 보이고 고치면 사라진다', async () => {
    mockPolicies()
    await renderPolicies()

    await userEvent.click(screen.getByRole('button', { name: '패턴 추가' }))
    const input = screen.getByRole('textbox', { name: '패턴 (3번째 줄)' })
    expect(input).toHaveFocus()
    expect(input).toHaveAccessibleDescription(/패턴은 \/로 시작하고/)

    await userEvent.type(input, 'orders/:id')
    expect(input).not.toHaveAttribute('aria-invalid')
    await userEvent.tab()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('패턴은 /로 시작해야 해요.')

    await userEvent.clear(input)
    await userEvent.type(input, '/orders/:id')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(screen.getByRole('row', { name: /GET \/orders\/:id/ })).toHaveTextContent('커스텀')
  })

  it('저장하면 모든 칸을 검사하고, 첫 오류 칸으로 포커스를 옮기고 보내지 않는다', async () => {
    const puts = mockPolicies()
    await renderPolicies()

    await userEvent.type(staleness('GET /posts/:slug'), '0')
    await userEvent.click(screen.getByRole('button', { name: '패턴 추가' }))
    await userEvent.click(save())

    // 빈 칸을 지나가기만 했을 때는 오류가 없다가, 저장할 때 모두 검사한다
    expect(staleness('GET /posts/:slug')).toHaveFocus()
    expect(staleness('GET /posts/:slug')).toHaveAccessibleDescription('1초 이상으로 써 주세요.')
    expect(screen.getByRole('textbox', { name: '패턴 (3번째 줄)' })).toHaveAccessibleDescription(
      '패턴을 입력해 주세요.',
    )
    expect(puts).toHaveLength(0)
  })

  it('숫자가 아닌 staleness도 바꾼 내용이라 저장 줄이 남고, 저장하면 칸에 알린다', async () => {
    const puts = mockPolicies()
    await renderPolicies()

    await userEvent.type(staleness('GET /posts/:slug'), 'abc')
    await userEvent.click(save())

    expect(staleness('GET /posts/:slug')).toHaveAccessibleDescription('초 단위 정수로 써 주세요.')
    expect(puts).toHaveLength(0)
  })

  it('(method, pattern)이 겹치면 뒤쪽 줄에 알린다. 커스텀 패턴끼리는 변수 이름만 달라도 겹친다', async () => {
    mockPolicies()
    await renderPolicies()

    await userEvent.click(screen.getByRole('button', { name: '패턴 추가' }))
    const same = screen.getByRole('textbox', { name: '패턴 (3번째 줄)' })
    await userEvent.type(same, '/products/:id')
    await userEvent.tab()
    expect(same).toHaveAccessibleDescription('이미 있는 패턴이에요.')

    await userEvent.clear(same)
    await userEvent.type(same, '/posts/:id')
    expect(same).toHaveAccessibleDescription('이미 있는 /posts/:slug 패턴과 같은 경로예요.')
  })

  it('서버가 거절한 칸은 그 칸 아래에 표시하고, 고치면 사라진다', async () => {
    mockPolicies()
    server.use(
      http.put('/api/projects/1/policies', () =>
        HttpResponse.json(
          { code: 'INVALID_REQUEST', message: '요청 값이 올바르지 않습니다.', details: { '[1].pattern': '중복' } },
          { status: 400 },
        ),
      ),
    )
    await renderPolicies()

    const pattern = screen.getByRole('textbox', { name: '패턴 (2번째 줄)' })
    await userEvent.type(pattern, 's')
    await userEvent.click(save())

    await waitFor(() => expect(pattern).toHaveFocus())
    expect(pattern).toHaveAccessibleDescription('서버가 이 패턴을 받지 않았어요. 형식과 중복을 다시 확인해 주세요.')
    expect(screen.getByRole('alert')).toHaveTextContent('저장하지 못했어요. 표시한 칸을 고쳐 주세요.')

    await userEvent.type(pattern, 'x')
    expect(pattern).not.toHaveAttribute('aria-invalid')
  })

  it('칸을 가릴 수 없는 서버 오류는 저장 버튼 위에 해요체로 보여 준다', async () => {
    mockPolicies()
    server.use(
      http.put('/api/projects/1/policies', () =>
        HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.', details: {} },
          { status: 500 },
        ),
      ),
    )
    await renderPolicies()

    await userEvent.type(staleness('GET /posts/:slug'), '30')
    await userEvent.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.')
    expect(save()).toBeEnabled()
  })

  it('줄을 지우고 저장하면 그 정책이 빠지고, 변경 취소는 처음 값으로 돌린다', async () => {
    const puts = mockPolicies()
    await renderPolicies()

    await userEvent.click(screen.getByRole('button', { name: 'GET /products/:id 삭제' }))
    expect(screen.queryByText('/products/:id')).not.toBeInTheDocument()
    // 지운 자리 옆 줄의 삭제 버튼으로 포커스가 간다
    expect(screen.getByRole('button', { name: 'GET /posts/:slug 삭제' })).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: '변경 취소' }))
    expect(screen.getByText('/products/:id')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'GET /posts/:slug 삭제' }))
    await userEvent.click(screen.getByRole('button', { name: 'GET /products/:id 삭제' }))
    expect(screen.getByText(/아직 정한 정책이 없어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '패턴 추가' })).toHaveFocus()
    await userEvent.click(save())

    await screen.findByRole('status')
    expect(puts).toEqual([[]])
  })

  it('저장하지 않고 다른 화면으로 가려 하면 확인하고, 취소하면 남는다', async () => {
    mockPolicies()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { router } = await renderPolicies()

    await userEvent.type(staleness('GET /posts/:slug'), '30')
    await userEvent.click(screen.getByRole('link', { name: '설정' }))

    expect(confirm).toHaveBeenCalledWith('저장하지 않은 변경이 있어요. 이 화면을 나가면 바꾼 내용이 사라져요.')
    expect(router.state.location.pathname).toBe('/projects/1/policies')
    expect(staleness('GET /posts/:slug')).toHaveValue('30')

    confirm.mockReturnValue(true)
    await userEvent.click(screen.getByRole('link', { name: '설정' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/1/settings'))
  })
})
