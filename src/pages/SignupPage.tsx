import { useState, type ChangeEvent, type FocusEvent, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { EMAIL_MAX, PASSWORD_MAX, USER_NAME_MAX, type SignupInput } from '../api/auth'
import { ApiError } from '../api/client'
import FormField from '../features/auth/FormField'
import SocialLogin from '../features/auth/SocialLogin'
import { useMe, useSignup } from '../features/auth/queries'
import { useFieldErrors } from '../features/auth/useFieldErrors'
import { safeNextPath, validateSignup, type SignupValues } from '../features/auth/validation'

const EMPTY: SignupValues = { name: '', email: '', password: '', passwordConfirm: '' }
const FIELD_IDS = {
  name: 'signup-name',
  email: 'signup-email',
  password: 'signup-password',
  passwordConfirm: 'signup-password-confirm',
} as const
const ORDER = ['name', 'email', 'password', 'passwordConfirm'] as const
/** 서버가 칸별 사유를 돌려줄 수 있는 칸 (비밀번호 확인은 화면에서만 검사한다) */
const SERVER_FIELDS = ['name', 'email', 'password'] as const
type ServerField = (typeof SERVER_FIELDS)[number]

/**
 * 회원가입. 이름은 사이드바 계정 영역에 보여서 받고, 회사는 화면 어디에도 쓰지 않아 받지 않는다 (서버에는 null).
 * 가입하면 바로 로그인된 상태가 되어 프로젝트 목록(또는 ?next=)으로 간다.
 */
export default function SignupPage() {
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const loginHref = `/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`
  const me = useMe()
  const mutation = useSignup()
  const [values, setValues] = useState<SignupValues>(EMPTY)
  const fields = useFieldErrors(validateSignup(values), ORDER)

  if (me.data) return <Navigate to={next} replace />

  const serverErrors = mutation.error ? serverFieldErrors(mutation.error, loginHref) : {}
  const hasServerFieldError = Object.keys(serverErrors).length > 0
  const formError = mutation.error && !hasServerFieldError ? errorMessage(mutation.error) : null

  /** 서버가 알린 칸 오류는 그 칸을 고치기 전까지만 보여 준다 */
  function serverErrorOf(field: keyof SignupValues): ReactNode {
    if (field === 'passwordConfirm' || !mutation.variables) return undefined
    return sentValue(values, field) === mutation.variables[field] ? serverErrors[field] : undefined
  }

  function update(field: keyof SignupValues, value: string) {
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
    const input: SignupInput = {
      name: sentValue(values, 'name'),
      email: sentValue(values, 'email'),
      password: sentValue(values, 'password'),
      company: null,
    }
    mutation.mutate(input, {
      onError: (error) => {
        // 이미 가입된 이메일처럼 칸 하나의 문제면 그 칸으로 옮겨 바로 고칠 수 있게 한다
        const field = SERVER_FIELDS.find((f) => serverFieldErrors(error, loginHref)[f])
        if (field) document.getElementById(FIELD_IDS[field])?.focus()
      },
    })
  }

  const fieldProps = (field: keyof SignupValues) => ({
    id: FIELD_IDS[field],
    value: values[field],
    error: fields.errorOf(field) ?? serverErrorOf(field),
    onChange: (e: ChangeEvent<HTMLInputElement>) => update(field, e.target.value),
    onBlur: (e: FocusEvent<HTMLInputElement>) => fields.blur(field, e.target.value),
  })

  return (
    <section className="auth">
      <h1 className="auth__title">회원가입</h1>
      <p className="auth__subtitle">액세스 로그를 올리면 API마다 알맞은 TTL을 추천해 드려요.</p>
      <form className="auth__form" onSubmit={handleSubmit} noValidate>
        <FormField label="이름" autoComplete="name" maxLength={USER_NAME_MAX} {...fieldProps('name')} />
        <FormField
          label="이메일"
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          maxLength={EMAIL_MAX}
          {...fieldProps('email')}
        />
        <FormField
          label="비밀번호"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          hint="8~64자"
          {...fieldProps('password')}
        />
        <FormField
          label="비밀번호 확인"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          {...fieldProps('passwordConfirm')}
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
          {mutation.isPending ? '가입하는 중…' : '가입하기'}
        </button>
      </form>
      <SocialLogin next={next} />
      <p className="auth__switch muted">
        이미 계정이 있으신가요? <Link to={loginHref}>로그인</Link>
      </p>
    </section>
  )
}

/** 서버로 보내는 값 (이름·이메일은 앞뒤 공백을 지운다) */
function sentValue(values: SignupValues, field: ServerField): string {
  return field === 'password' ? values.password : values[field].trim()
}

/** 서버 검증 오류(details)와 이메일 중복(409)을 칸 오류로 바꾼다. */
function serverFieldErrors(error: Error, loginHref: string): Partial<Record<ServerField, ReactNode>> {
  if (!(error instanceof ApiError)) return {}
  if (error.code === 'EMAIL_ALREADY_EXISTS')
    return {
      email: (
        <>
          {error.message} <Link to={loginHref}>로그인하기</Link>
        </>
      ),
    }
  const result: Partial<Record<ServerField, ReactNode>> = {}
  for (const field of SERVER_FIELDS) {
    const reason = error.details[field]
    if (typeof reason === 'string') result[field] = reason
  }
  return result
}

function errorMessage(error: Error): string {
  return error instanceof ApiError ? error.message : '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
