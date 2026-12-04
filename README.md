# TTL Advisor — Frontend

TTL Advisor 웹 클라이언트입니다. API 명세는 [backend/docs/API.md](https://github.com/TTL-ADVISOR/backend/blob/main/docs/API.md)를 참고하세요.

Stack: React 19 · TypeScript · Vite · React Router · TanStack Query · Recharts
Test: Vitest · React Testing Library · MSW

## 로컬 실행

백엔드를 먼저 띄웁니다 ([backend README](https://github.com/TTL-ADVISOR/backend#readme)).

```bash
npm install
npm run dev
```

http://localhost:5173 에서 열립니다. `/api` 요청은 개발 서버가 백엔드(기본 `http://localhost:8080`)로 넘깁니다.
다른 주소를 쓰려면 `.env.local`에 `VITE_API_PROXY_TARGET=http://localhost:9090`처럼 지정합니다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run dev:mock` | 백엔드 없이 목 API로 개발 서버 (`src/mocks/`) |
| `npm test` | 테스트 (Vitest, MSW로 API 모킹) |
| `npm run build` | 타입 검사 후 빌드 |
| `npm run lint` | oxlint |

## Docker

빌드한 파일을 nginx가 서빙하고, `/api`는 백엔드로 넘깁니다 (`docker/default.conf.template`).

```bash
docker build -t ttl-advisor-frontend .
```

```bash
docker run --rm -p 8081:80 -e BACKEND_URL=http://host.docker.internal:8080 ttl-advisor-frontend
```

| 환경 변수 | 기본값 | 설명 |
|---|---|---|
| `BACKEND_URL` | `http://backend:8080` | `/api` 요청을 넘길 주소. 끝에 `/`를 붙이지 않습니다 |

- 브라우저가 보낸 `Host`를 그대로 넘겨서, 세션·CSRF 쿠키와 `X-XSRF-TOKEN` 헤더가 같은 출처 요청으로 동작합니다.
- 앞에 HTTPS 프록시를 두면 `X-Forwarded-Proto`를 보내 주세요. 백엔드가 쿠키에 `Secure`를 붙이는 근거입니다.
- 전체 실행(`docker compose up`)은 [백엔드 저장소](https://github.com/TTL-ADVISOR/backend#전체-실행-docker)에서 합니다.

## 구조

```
src/
  api/         API 클라이언트(apiFetch, ApiError)와 공통 타입
  app/         App, 라우트, QueryClient 설정
  components/  공통 컴포넌트 (Layout)
  features/    기능별 부품과 데이터 연결 (auth, projects, uploads, analyses …)
  mocks/       분석 API 목 (테스트와 dev:mock)
  pages/       화면
  test/        테스트 설정 (MSW 서버, 렌더 헬퍼)
```
