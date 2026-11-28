import { Link, Outlet } from 'react-router'
import AuthPanel from '../features/auth/AuthPanel'
import BrandMark from './BrandMark'

/**
 * 로그인·회원가입 전용 화면: 왼쪽 로고와 폼, 오른쪽 먹색 면에 "로그가 추천이 되는" 그림.
 * 로고는 왼쪽 위에만 둔다. 로그인과 회원가입의 오른쪽 면은 같아서 오가도 화면이 흔들리지 않는다.
 * 1024px보다 좁으면 오른쪽 면을 숨긴다.
 */
export default function AuthLayout() {
  return (
    <div className="auth-shell">
      <div className="auth-shell__side">
        <header className="auth-shell__header">
          <Link to="/" className="brand">
            <BrandMark className="brand__mark" />
            <span className="brand__name">TTL Advisor</span>
          </Link>
        </header>
        <main className="auth-shell__form">
          <Outlet />
        </main>
      </div>
      <AuthPanel />
    </div>
  )
}
