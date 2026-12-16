import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import './index.css'

/**
 * npm run dev:mock 이면 백엔드 대신 브라우저 안의 목(src/mocks/browser.ts)이 API에 답한다.
 * 운영 빌드에서는 조건이 거짓으로 굳어 목 코드가 번들에 들어가지 않는다.
 */
async function enableMocking() {
  if (!import.meta.env.DEV || import.meta.env.VITE_MOCK_API !== 'on') return
  const { startMockWorker } = await import('./mocks/browser')
  await startMockWorker()
}

void enableMocking().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
