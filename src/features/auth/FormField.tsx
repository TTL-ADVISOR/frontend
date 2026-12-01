import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import Icon from '../../components/Icon'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: ReactNode
  error?: ReactNode
  hint?: string
}

/**
 * 라벨·입력·안내·오류를 묶는다.
 * 오류가 나면 안내 자리에 오류 문구를 대신 보여 준다. 같은 말을 두 번 하지 않고, 칸 아래 높이도 흔들리지 않는다.
 * 보이는 문구는 aria-describedby로, 오류인지는 aria-invalid로 입력에 연결한다.
 * 비밀번호 칸에는 입력한 값을 보고 숨기는 버튼을 붙인다.
 */
export default function FormField({ id, label, error, hint, type, ...input }: Props) {
  const [revealed, setRevealed] = useState(false)
  const message = error ?? hint
  const messageId = message ? `${id}-${error ? 'error' : 'hint'}` : undefined
  const isPassword = type === 'password'
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className={isPassword ? 'field__control field__control--password' : 'field__control'}>
        <input
          id={id}
          className="input"
          type={isPassword && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={messageId}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            className="field__reveal"
            aria-label="비밀번호 보기"
            aria-pressed={revealed}
            aria-controls={id}
            title={revealed ? '비밀번호 숨기기' : '비밀번호 보기'}
            onClick={() => setRevealed((value) => !value)}
          >
            <Icon name={revealed ? 'eyeOff' : 'eye'} />
          </button>
        )}
      </div>
      {message && (
        <p id={messageId} className={error ? 'field-error' : 'field__hint'}>
          {message}
        </p>
      )}
    </div>
  )
}
