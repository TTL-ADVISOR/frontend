import { useState } from 'react'

/**
 * 폼 칸의 오류를 언제 보여 줄지 정한다.
 * - 칸을 벗어날 때 값이 있으면 검사한다. 빈 칸을 지나가기만 했을 때는 오류를 띄우지 않는다.
 * - 제출하면 모든 칸을 검사한다.
 * - 한 번 검사한 칸은 입력할 때마다 다시 검사해서, 고치면 오류가 바로 사라진다.
 * 오류는 지금 값으로 매번 계산한 것(errors)을 받는다. 따로 저장하지 않아 값과 어긋날 일이 없다.
 */
export function useFieldErrors<F extends string>(errors: Partial<Record<F, string>>, order: readonly F[]) {
  const [checked, setChecked] = useState<ReadonlySet<F>>(() => new Set())

  function check(fields: readonly F[]) {
    setChecked((prev) => (fields.every((field) => prev.has(field)) ? prev : new Set([...prev, ...fields])))
  }

  return {
    /** 보여 줄 오류. 아직 검사하지 않은 칸이면 undefined */
    errorOf: (field: F) => (checked.has(field) ? errors[field] : undefined),
    /** 칸을 벗어날 때 */
    blur(field: F, value: string) {
      if (value.trim()) check([field])
    },
    /** 제출할 때: 모든 칸을 검사하고, 오류가 있는 첫 칸을 돌려준다 (없으면 undefined) */
    checkAll(): F | undefined {
      check(order)
      return order.find((field) => errors[field])
    },
  }
}
