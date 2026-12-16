import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { safeNextPath } from '../features/auth/validation'
import { renderRoute } from '../test/render'
import { loggedOut, server, testUser } from '../test/server'

// 응답 본문은 한 번만 읽을 수 있으므로 요청마다 새로 만든다
const invalidCredentials = () =>
  HttpResponse.json(
    { code: 'INVALID_CREDENTIALS', message: '이메일 또는 비밀번호가 올바르지 않습니다.', details: {} },
    { status: 401 },
  )

describe('로그인이 필요한 화면', () => {
  it('로그인하지 않았으면 로그인 화면으로 보내고, 돌아올 주소를 남긴다', async () => {
    server.use(loggedOut)
    const { router } = renderRoute('/projects/3')

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?next=%2Fprojects%2F3')
  })

  it('사용 중 세션이 만료되면(401 UNAUTHORIZED) 로그인 화면으로 보낸다', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json({ code: 'UNAUTHORIZED', message: '로그인이 필요합니다.', details: {} }, { status: 401 }),
      ),
    )
    const { router } = renderRoute('/projects')

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })
})

describe('로그인', () => {
  it('성공하면 원래 가려던 화면으로 가고 헤더에 이름이 보인다', async () => {
    server.use(loggedOut)
    let body: unknown
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(testUser)
      }),
      http.get('/api/projects/3', () =>
        HttpResponse.json({ id: 3, name: '쇼핑몰', createdAt: testUser.createdAt, uploadCount: 0, latestAnalysisId: null }),
      ),
    )
    const { router } = renderRoute('/login?next=%2Fprojects%2F3')

    await userEvent.type(await screen.findByLabelText('이메일'), '  dev@example.com ')
    await userEvent.type(screen.getByLabelText('비밀번호'), 'correct-horse-1')
    await userEvent.click(screen.getByRole('button', { name: '로그인' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/3'))
    expect(body).toEqual({ email: 'dev@example.com', password: 'correct-horse-1' })
    expect(await screen.findByText('박개발')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument()
  })

  it('실패하면 버튼 위에 어느 칸인지 가리지 않고 알리고, 로그인 화면에 머문다', async () => {
    server.use(loggedOut, http.post('/api/auth/login', () => invalidCredentials()))
    const { router } = renderRoute('/login')

    await userEvent.type(await screen.findByLabelText('이메일'), 'dev@example.com')
    await userEvent.type(screen.getByLabelText('비밀번호'), 'wrong-pass')
    await userEvent.click(screen.getByRole('button', { name: '로그인' }))

    // 서버 문구(합니다체)가 아니라 화면 말투로 바꾼 문구
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('이메일 또는 비밀번호가 맞지 않아요.')
    expect(alert.nextElementSibling).toBe(screen.getByRole('button', { name: '로그인' }))
    expect(router.state.location.pathname).toBe('/login')
  })

  it('보내는 동안 버튼을 막고 진행 중임을 보여 준다', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    let posts = 0
    server.use(
      loggedOut,
      http.post('/api/auth/login', async () => {
        posts += 1
        await gate
        return invalidCredentials()
      }),
    )
    renderRoute('/login')

    await userEvent.type(await screen.findByLabelText('이메일'), 'dev@example.com')
    await userEvent.type(screen.getByLabelText('비밀번호'), 'wrong-pass')
    await userEvent.click(screen.getByRole('button', { name: '로그인' }))

    const busy = await screen.findByRole('button', { name: '로그인 중…' })
    expect(busy).toBeDisabled()
    // 입력 칸에서 Enter를 다시 눌러도 두 번 보내지 않는다
    await userEvent.type(screen.getByLabelText('비밀번호'), '{Enter}')
    release()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(posts).toBe(1)
  })

  it('빈 값은 보내지 않고 바로 알려 준다', async () => {
    let posts = 0
    server.use(
      loggedOut,
      http.post('/api/auth/login', () => {
        posts += 1
        return invalidCredentials()
      }),
    )
    renderRoute('/login')

    await userEvent.click(await screen.findByRole('button', { name: '로그인' }))

    expect(screen.getByLabelText('이메일')).toHaveAccessibleDescription('이메일을 입력해 주세요.')
    expect(screen.getByLabelText('이메일')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('비밀번호')).toHaveAccessibleDescription('비밀번호를 입력해 주세요.')
    // 첫 오류 칸으로 옮겨 바로 고칠 수 있게 한다
    expect(screen.getByLabelText('이메일')).toHaveFocus()
    expect(posts).toBe(0)
  })

  it('칸을 벗어날 때 검사하고, 고치면 입력하는 대로 오류가 사라진다', async () => {
    server.use(loggedOut)
    renderRoute('/login')

    const email = await screen.findByLabelText('이메일')
    // 빈 칸을 지나가기만 하면 탓하지 않는다
    await userEvent.click(email)
    await userEvent.tab()
    expect(email).not.toHaveAttribute('aria-invalid')

    await userEvent.type(email, 'dev')
    expect(email).not.toHaveAttribute('aria-invalid')
    await userEvent.tab()
    expect(email).toHaveAccessibleDescription('이메일 형식이 올바르지 않아요.')

    await userEvent.type(email, '@example.com')
    expect(email).not.toHaveAttribute('aria-invalid')
    expect(email).toHaveAccessibleDescription('')
  })

  it('비밀번호 보기 버튼으로 입력한 비밀번호를 보고 다시 숨긴다', async () => {
    server.use(loggedOut)
    renderRoute('/login')

    const password = await screen.findByLabelText('비밀번호')
    const reveal = screen.getByRole('button', { name: '비밀번호 보기' })
    expect(password).toHaveAttribute('type', 'password')
    await userEvent.click(reveal)
    expect(password).toHaveAttribute('type', 'text')
    expect(reveal).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(reveal)
    expect(password).toHaveAttribute('type', 'password')
    // 오른쪽 면: 로그가 결과 한 줄(엔드포인트 → 추천 TTL)이 되는 그림. 흐르는 로그 줄은 장식이라 읽히지 않는다
    const panel = screen.getByRole('complementary', { name: '캐시 TTL, 감 말고 로그로' })
    expect(within(panel).getByText('GET /products/:id')).toBeInTheDocument()
    expect(within(panel).getByText('1분')).toBeInTheDocument()
    for (const line of within(panel).getAllByText(/latencyMs/)) {
      expect(line.closest('[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('이미 로그인했으면 로그인 화면 대신 프로젝트 목록으로 간다', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.json([])))
    const { router } = renderRoute('/login')

    await waitFor(() => expect(router.state.location.pathname).toBe('/projects'))
  })

  it('소셜 로그인 실패 코드(?error=)를 안내한다', async () => {
    server.use(loggedOut)
    renderRoute('/login?error=EMAIL_ALREADY_REGISTERED')

    expect(await screen.findByRole('alert')).toHaveTextContent('이미 이메일로 가입된 계정이에요')
  })
})

describe('소셜 로그인', () => {
  it('서버가 켠 제공자만 링크로 보여 주고, 가려던 화면을 함께 넘긴다', async () => {
    server.use(
      loggedOut,
      http.get('/api/auth/oauth2/providers', () => HttpResponse.json({ providers: ['github'] })),
    )
    renderRoute('/login?next=%2Fprojects%2F3')

    const link = await screen.findByRole('link', { name: 'GitHub로 계속하기' })
    expect(link).toHaveAttribute('href', '/api/auth/oauth2/authorization/github?next=%2Fprojects%2F3')
    expect(screen.queryByRole('link', { name: 'Google로 계속하기' })).not.toBeInTheDocument()
  })

  it('켠 제공자가 없으면 버튼도 구분선도 없다', async () => {
    server.use(loggedOut)
    renderRoute('/signup')

    expect(await screen.findByRole('button', { name: '가입하기' })).toBeInTheDocument()
    expect(screen.queryByText('또는')).not.toBeInTheDocument()
  })
})

describe('회원가입', () => {
  async function fill(values: Partial<Record<string, string>>) {
    const labels: Record<string, string> = {
      name: '이름',
      email: '이메일',
      password: '비밀번호',
      passwordConfirm: '비밀번호 확인',
    }
    for (const [field, value] of Object.entries(values)) {
      if (value) await userEvent.type(await screen.findByLabelText(labels[field]), value)
    }
  }

  it('가입하면 앞뒤 공백을 지워 보내고(회사 칸은 없어 null), 바로 로그인된 채 프로젝트 목록으로 간다', async () => {
    let body: unknown
    server.use(
      loggedOut,
      http.post('/api/auth/signup', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(testUser, { status: 201 })
      }),
      http.get('/api/projects', () => HttpResponse.json([])),
    )
    const { router } = renderRoute('/signup')

    await fill({ name: ' 박개발 ', email: ' dev@example.com ', password: 'correct-horse-1', passwordConfirm: 'correct-horse-1' })
    await userEvent.click(screen.getByRole('button', { name: '가입하기' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/projects'))
    expect(body).toEqual({ name: '박개발', email: 'dev@example.com', password: 'correct-horse-1', company: null })
    expect(screen.queryByLabelText(/회사/)).not.toBeInTheDocument()
  })

  it('비밀번호 확인이 다르거나, 한글 비밀번호가 72바이트를 넘으면 보내지 않는다', async () => {
    let posts = 0
    server.use(
      loggedOut,
      http.post('/api/auth/signup', () => {
        posts += 1
        return HttpResponse.json(testUser, { status: 201 })
      }),
    )
    renderRoute('/signup')

    await fill({ name: '박개발', email: 'dev@example.com', password: 'correct-horse-1', passwordConfirm: 'correct-horse-2' })
    await userEvent.click(screen.getByRole('button', { name: '가입하기' }))
    expect(screen.getByLabelText('비밀번호 확인')).toHaveAccessibleDescription('비밀번호가 일치하지 않아요.')
    expect(screen.getByLabelText('비밀번호 확인')).toHaveFocus()

    const password = screen.getByLabelText('비밀번호')
    await userEvent.clear(password)
    await userEvent.type(password, '가'.repeat(25))
    await userEvent.click(screen.getByRole('button', { name: '가입하기' }))
    expect(password).toHaveAccessibleDescription(
      '비밀번호가 너무 길어요. 한글은 24자, 영문·숫자는 64자까지 쓸 수 있어요.',
    )

    expect(posts).toBe(0)
  })

  it('비밀번호가 짧아도 확인 칸이 다르면 확인 칸에 알리고, 안내(8~64자) 자리는 오류 문구로 바뀐다', async () => {
    server.use(loggedOut)
    renderRoute('/signup')

    const password = await screen.findByLabelText('비밀번호')
    expect(password).toHaveAccessibleDescription('8~64자')
    await fill({ password: 'short', passwordConfirm: 'other' })
    await userEvent.tab()

    // 안내와 오류가 같은 말을 두 번 하지 않게, 안내 자리에 오류만 보인다
    expect(password).toHaveAccessibleDescription('비밀번호는 8~64자로 입력해 주세요.')
    expect(screen.queryByText('8~64자')).not.toBeInTheDocument()
    expect(screen.getByLabelText('비밀번호 확인')).toHaveAccessibleDescription('비밀번호가 일치하지 않아요.')

    // 확인 칸을 맞추면 바로 사라진다
    const confirm = screen.getByLabelText('비밀번호 확인')
    await userEvent.clear(confirm)
    await userEvent.type(confirm, 'short')
    expect(confirm).not.toHaveAttribute('aria-invalid')
  })

  it('이미 가입된 이메일(409)은 이메일 칸에 표시한다', async () => {
    server.use(
      loggedOut,
      http.post('/api/auth/signup', () =>
        HttpResponse.json(
          { code: 'EMAIL_ALREADY_EXISTS', message: '이미 가입된 이메일입니다.', details: {} },
          { status: 409 },
        ),
      ),
    )
    renderRoute('/signup')

    await fill({ name: '박개발', email: 'dev@example.com', password: 'correct-horse-1', passwordConfirm: 'correct-horse-1' })
    await userEvent.click(screen.getByRole('button', { name: '가입하기' }))

    const email = screen.getByLabelText('이메일')
    await waitFor(() => expect(email).toHaveAccessibleDescription('이미 가입된 이메일이에요. 로그인하기'))
    expect(email).toHaveFocus()
    expect(screen.getByRole('link', { name: '로그인하기' })).toHaveAttribute('href', '/login')

    // 이메일을 고치면 서버가 알린 오류는 사라진다
    await userEvent.type(email, 'x')
    expect(email).not.toHaveAttribute('aria-invalid')
  })
})

describe('로그아웃', () => {
  it('로그아웃하면 (돌아갈 주소 없이) 소개 화면으로 가고 계정 정보가 사라진다', async () => {
    let loggedIn = true
    server.use(
      http.get('/api/auth/me', () =>
        loggedIn
          ? HttpResponse.json(testUser)
          : HttpResponse.json({ code: 'UNAUTHORIZED', message: '', details: {} }, { status: 401 }),
      ),
      http.post('/api/auth/logout', () => {
        loggedIn = false
        return new HttpResponse(null, { status: 204 })
      }),
      http.get('/api/projects', () => HttpResponse.json([])),
    )
    const { router } = renderRoute('/projects')

    await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }))

    expect(await screen.findByRole('link', { name: '시작하기' })).toBeInTheDocument()
    // 직접 로그아웃하면 보던 화면으로 돌아오는 ?next=를 남기지 않는다
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/'))
    expect(screen.queryByText('박개발')).not.toBeInTheDocument()
  })
})

describe('로그아웃 실패와 CSRF', () => {
  it('로그아웃 요청이 서버 오류로 실패하면 로그인 상태를 유지하고 실패를 알린다', async () => {
    server.use(
      http.post('/api/auth/logout', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.', details: {} }, { status: 500 }),
      ),
      http.get('/api/projects', () => HttpResponse.json([])),
    )
    const { router } = renderRoute('/projects')

    await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('로그아웃하지 못했어요')
    expect(router.state.location.pathname).toBe('/projects')
    expect(screen.getByText('박개발')).toBeInTheDocument()
  })

  it('로그인 없이 쓰기 요청을 보내면 403(CSRF) → 토큰 재발급 → 401을 거쳐 로그인 화면으로 간다', async () => {
    let meCalls = 0
    server.use(
      // 처음 로그인 확인은 로그인 상태(화면 진입용), 이후 토큰 재발급 요청은 세션이 끝난 상태
      http.get('/api/auth/me', () => {
        meCalls += 1
        if (meCalls === 1) return HttpResponse.json(testUser)
        document.cookie = 'XSRF-TOKEN=fresh; path=/'
        return HttpResponse.json({ code: 'UNAUTHORIZED', message: '', details: {} }, { status: 401 })
      }),
      http.get('/api/projects', () => HttpResponse.json([])),
      http.post('/api/projects', ({ request }) =>
        request.headers.get('X-XSRF-TOKEN') === 'fresh'
          ? HttpResponse.json({ code: 'UNAUTHORIZED', message: '로그인이 필요합니다.', details: {} }, { status: 401 })
          : HttpResponse.json({ code: 'CSRF_TOKEN_INVALID', message: '', details: {} }, { status: 403 }),
      ),
    )
    const { router } = renderRoute('/projects')

    await userEvent.type(await screen.findByLabelText('새 프로젝트'), '쇼핑몰')
    await userEvent.click(screen.getByRole('button', { name: '만들기' }))

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })
})

describe('safeNextPath', () => {
  it('같은 사이트 경로만 허용하고 나머지는 프로젝트 목록으로 바꾼다', () => {
    expect(safeNextPath('/projects/3?tab=a')).toBe('/projects/3?tab=a')
    expect(safeNextPath('//evil.example')).toBe('/projects')
    expect(safeNextPath('/\\evil.example')).toBe('/projects')
    expect(safeNextPath('https://evil.example')).toBe('/projects')
    expect(safeNextPath(null)).toBe('/projects')
  })
})
