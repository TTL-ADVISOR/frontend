import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import FormField from '../features/auth/FormField'
import SocialLogin from '../features/auth/SocialLogin'
import { useLogin, useMe } from '../features/auth/queries'
import { useFieldErrors } from '../features/auth/useFieldErrors'
import { safeNextPath, validateLogin, type LoginValues } from '../features/auth/validation'

/** 소셜 로그인(B18)이 실패해 돌아왔을 때 붙는 ?error= 코드 (API.md 0-5). */
const OAUTH_ERRORS: Record<string, string> = {
  EMAIL_ALREADY_REGISTERED: '이미 이메일로 가입된 계정이에요. 이메일과 비밀번호로 로그인해 주세요.',
  OAUTH_EMAIL_UNVERIFIED: '인증된 이메일을 받지 못했어요. 계정의 이메일 인증을 확인해 주세요.',
  OAUTH_FAILED: '소셜 로그인에 실패했어요. 다시 시도해 주세요.',
}

const FIELD_IDS = { email: 'login-email', password: 'login-password' } as const
const ORDER = ['email', 'password'] as const

export default function LoginPage() {
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const me = useMe()
  const mutation = useLogin()
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' })
  const fields = useFieldErrors(validateLogin(values), ORDER)

  if (me.data) return <Navigate to={next} replace />

  function update(field: keyof LoginValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending) return
    const firstError = fields.checkAll()
    if (firstError) {
      document.getElementById(FIELD_IDS[firstError])?.focus()
      return
    }
    mutation.mutate({ email: values.email.trim(), password: values.password })
  }

  // 로그인 실패(401)는 어느 칸이 틀렸는지 알 수 없으니 버튼 바로 위에 한 번 알린다
  const oauthError = params.get('error')
  const formError = mutation.error
    ? mutation.error instanceof ApiError
      ? mutation.error.message
      : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'
    : oauthError
      ? (OAUTH_ERRORS[oauthError] ?? OAUTH_ERRORS.OAUTH_FAILED)
      : null

  return (
    <section className="auth">
      <h1 className="auth__title">로그인</h1>
      <p className="auth__subtitle">다시 오신 걸 환영해요. 계정 정보를 입력해 주세요.</p>
      <form className="auth__form" onSubmit={handleSubmit} noValidate>
        <FormField
          id={FIELD_IDS.email}
          label="이메일"
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          value={values.email}
          error={fields.errorOf('email')}
          onChange={(e) => update('email', e.target.value)}
          onBlur={(e) => fields.blur('email', e.target.value)}
        />
        <FormField
          id={FIELD_IDS.password}
          label="비밀번호"
          type="password"
          autoComplete="current-password"
          value={values.password}
          error={fields.errorOf('password')}
          onChange={(e) => update('password', e.target.value)}
          onBlur={(e) => fields.blur('password', e.target.value)}
        />
        {formError && (
          <p role="alert" className="notice notice--error auth__notice">
            {formError}
          </p>
        )}
        <button
          type="submit"
          className="button button--primary auth__submit"
          disabled={mutation.isPending}
          aria-busy={mutation.isPending || undefined}
        >
          {mutation.isPending && <span className="spinner" aria-hidden="true" />}
          {mutation.isPending ? '로그인 중…' : '로그인'}
        </button>
      </form>
      <SocialLogin next={next} />
      <p className="auth__switch muted">
        계정이 없으신가요?{' '}
        <Link to={`/signup${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>회원가입</Link>
      </p>
    </section>
  )
}
