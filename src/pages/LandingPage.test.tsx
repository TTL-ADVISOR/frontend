import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '../test/render'
import { loggedOut, server } from '../test/server'

/** 화면 낭독기가 읽는 글자만 꺼낸다 (설명 칸 높이를 맞추려고 숨겨 둔 다른 설명은 뺀다) */
function spokenText(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement
  copy.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove())
  return copy.textContent
}

describe('소개 화면', () => {
  it('로그인하지 않았으면 윗줄에 로그인·회원가입, 첫 화면에 시작하기를 한 번씩 보여 주고, 시작하기는 회원가입으로 간다', async () => {
    server.use(loggedOut)
    const { router } = renderRoute('/')

    const header = await screen.findByRole('navigation', { name: '계정' })
    expect(await within(header).findByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login')
    expect(within(header).getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup')
    expect(screen.queryByRole('link', { name: /내 프로젝트로/ })).not.toBeInTheDocument()
    expect(within(header).queryByRole('link', { name: '시작하기' })).not.toBeInTheDocument()
    // 같은 버튼을 반복하지 않는다
    expect(screen.getAllByRole('link', { name: /시작하기|로그인|회원가입/ })).toHaveLength(3)
    // 사이드바 없이 단독 화면으로 보여 준다
    expect(screen.queryByRole('complementary', { name: '사이드바' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: '시작하기' }))
    expect(await screen.findByRole('heading', { name: '회원가입' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/signup')
  })

  it('예시 결과와 동작 방식을 보여 준다', async () => {
    server.use(loggedOut)
    renderRoute('/')

    expect(await screen.findByRole('img', { name: /추천 TTL은 1분/ })).toBeInTheDocument()
    // 첫 화면 오른쪽의 결과 예시 표
    const results = screen.getByRole('table', { name: /결과 예시/ })
    expect(within(results).getByRole('rowheader', { name: 'GET /products/:id' }).closest('tr')).toHaveTextContent('1분')
    expect(results).toHaveTextContent('캐시 비추천')
    const steps = within(screen.getByRole('region', { name: '이렇게 동작해요' })).getAllByRole('heading', { level: 3 })
    expect(steps.map((h) => h.textContent)).toEqual([
      '로그 올리기',
      '엔드포인트로 묶기',
      'TTL마다 재생하기',
      '추천 받기',
    ])
  })

  it('결과 예시 표에서 엔드포인트를 고르면 오른쪽 판정·근거·곡선이 그 엔드포인트로 바뀐다', async () => {
    server.use(loggedOut)
    renderRoute('/')

    const first = await screen.findByRole('button', { name: 'GET /products/:id' })
    expect(first).toHaveAttribute('aria-pressed', 'true')
    const detail = document.getElementById(first.getAttribute('aria-controls')!)!
    expect(spokenText(detail)).toContain('1분이면 예상 히트율 74%')

    // 누르면 바로 바뀌고, 고른 행만 눌린 상태다
    const list = screen.getByRole('button', { name: 'GET /products' })
    await userEvent.click(list)
    expect(list).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(within(detail).getByRole('img', { name: /추천 TTL은 30초/ })).toBeInTheDocument()
    expect(spokenText(detail)).toContain('30초면 예상 히트율 68%')
    expect(spokenText(detail)).not.toContain('1분이면')

    // 키보드로 옮겨 가도 바뀐다. 추천이 아니면 추천 TTL 대신 판정을 보여 준다
    const search = screen.getByRole('button', { name: 'GET /search' })
    act(() => search.focus())
    expect(search).toHaveAttribute('aria-pressed', 'true')
    expect(within(detail).getByText('데이터 부족')).toBeInTheDocument()
    expect(within(detail).getByRole('img', { name: /그리지 않았다/ })).toBeInTheDocument()

    // 마우스는 행 위에 잠깐 머물러야 바꾼다 (오른쪽으로 비스듬히 지나가는 행은 잡지 않는다)
    const cart = screen.getByRole('button', { name: 'GET /users/:id/cart' })
    await userEvent.hover(cart.closest('tr')!)
    await userEvent.unhover(cart.closest('tr')!)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(cart).toHaveAttribute('aria-pressed', 'false')

    await userEvent.hover(cart.closest('tr')!)
    await waitFor(() => expect(cart).toHaveAttribute('aria-pressed', 'true'))
    expect(within(detail).getByText('캐시 비추천')).toBeInTheDocument()
    expect(spokenText(detail)).toContain('1시간까지 늘려도 히트율이 6%에 그쳐요')
    // 마우스가 떠나도 고른 행은 남는다
    await userEvent.unhover(cart.closest('tr')!)
    expect(cart).toHaveAttribute('aria-pressed', 'true')
  })

  it('로그 형식, 설정 예시, 자주 묻는 질문을 보여 주고 탭으로 바꿔 본다', async () => {
    server.use(loggedOut)
    renderRoute('/')

    const format = await screen.findByRole('region', { name: '로그 형식' })
    expect(
      within(format)
        .getAllByRole('row')
        .map((row) => row.querySelector('th')?.textContent)
        .slice(1),
    ).toEqual(['ts', 'method', 'path', 'status', 'latencyMs', 'size', 'respHash'])

    const config = screen.getByRole('region', { name: '추천을 설정으로' })
    // 주 사용자가 Spring 개발자라 Spring 탭이 먼저다
    expect(within(config).getByRole('tab', { name: 'Spring Cache' })).toHaveAttribute('aria-selected', 'true')
    expect(within(config).getByRole('tabpanel')).toHaveTextContent('entryTtl(Duration.ofSeconds(60))')
    await userEvent.click(within(config).getByRole('tab', { name: 'HTTP 헤더' }))
    expect(within(config).getByRole('tabpanel')).toHaveTextContent('Cache-Control: public, max-age=60')
    // 화살표로도 옮긴다
    await userEvent.keyboard('{ArrowLeft}')
    expect(within(config).getByRole('tab', { name: 'Redis' })).toHaveFocus()
    expect(within(config).getByRole('tabpanel')).toHaveTextContent('EX 60')

    const faq = screen.getByRole('region', { name: '자주 묻는 질문' })
    expect(within(faq).getByText('respHash가 없으면 어떻게 되나요?')).toBeInTheDocument()
  })

  it('바닥글에 서비스·문서·소스 코드 링크와 만든 기술을 보여 준다', async () => {
    server.use(loggedOut)
    renderRoute('/')

    const footer = await screen.findByRole('navigation', { name: '바닥글' })
    const group = (name: string) =>
      within(within(footer).getByRole('list', { name }))
        .getAllByRole('link')
        .map((link) => link.textContent)
    expect(group('서비스')).toEqual(['동작 방식', '로그 형식', '추천을 설정으로', '자주 묻는 질문'])
    expect(group('문서')).toEqual(['API 명세', '설계 문서', '로드맵'])
    expect(group('소스 코드')).toEqual(['백엔드', '프론트엔드', 'GitHub'])
    // 페이지 안 링크는 실제 제목으로 이어진다
    for (const link of within(footer)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('#'))) {
      expect(document.getElementById(link.getAttribute('href')!.slice(1))).not.toBeNull()
    }
    expect(within(footer).getByRole('link', { name: 'API 명세' })).toHaveAttribute(
      'href',
      'https://github.com/TTL-ADVISOR/backend/blob/main/docs/API.md',
    )
    expect(within(footer).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/TTL-ADVISOR',
    )
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Spring Boot 4.1')
  })

  it('로그인했으면 내 프로젝트로 가는 버튼을 보여 준다', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.json([])))
    const { router } = renderRoute('/')

    const header = await screen.findByRole('navigation', { name: '계정' })
    const toProjects = await within(header).findByRole('link', { name: '내 프로젝트로' })
    // 이미 가입했으니 시작하기·로그인·회원가입은 보이지 않는다
    expect(screen.queryByRole('link', { name: /시작하기|로그인|회원가입/ })).not.toBeInTheDocument()

    await userEvent.click(toProjects)
    expect(await screen.findByRole('heading', { name: '프로젝트' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/projects')
  })
})
