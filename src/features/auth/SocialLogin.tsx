import { useQuery } from '@tanstack/react-query'
import { fetchOAuthProviders } from '../../api/auth'

const LABELS: Record<string, string> = { google: 'Google', github: 'GitHub' }

/**
 * 소셜 로그인 버튼 (API 0-5). 서버가 켠 제공자만 보여 주고, 하나도 없거나 확인에 실패하면 아무것도 그리지 않는다.
 * 로그인은 fetch가 아니라 브라우저 이동이라 링크다.
 */
export default function SocialLogin({ next }: { next: string }) {
  const { data } = useQuery({ queryKey: ['oauth-providers'], queryFn: fetchOAuthProviders, staleTime: Infinity })
  const providers = (data?.providers ?? []).filter((id) => id in LABELS)
  if (providers.length === 0) return null

  return (
    <div className="auth__social">
      <p className="auth__or muted">또는</p>
      {providers.map((id) => (
        <a key={id} className="button" href={`/api/auth/oauth2/authorization/${id}?next=${encodeURIComponent(next)}`}>
          {LABELS[id]}로 계속하기
        </a>
      ))}
    </div>
  )
}
