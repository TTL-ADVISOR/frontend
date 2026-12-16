import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useBeforeUnload, useBlocker } from 'react-router'
import { ApiError } from '../../api/client'
import { POLICIES_MAX, type Policy, type PolicyInput, type PolicyMethod } from '../../api/policies'
import type { ProjectSummary } from '../../api/projects'
import Icon from '../../components/Icon'
import { useSavePolicies } from './queries'
import { readServerFieldErrors, SERVER_FIELD_MESSAGES, type PolicyField } from './serverErrors'
import { findDuplicates, parseStaleness, readableSeconds, validatePattern, validateStaleness } from './validation'

/** 화면에서 편집하는 정책 한 줄. 입력 중인 값이라 staleness도 글자로 들고 있는다 */
interface Row {
  /** React key와 입력칸 id에 쓰는 화면용 식별자 */
  uid: string
  method: PolicyMethod
  pattern: string
  staleness: string
  isCustomPattern: boolean
}

const FIELDS: readonly PolicyField[] = ['pattern', 'maxStalenessSec']
const LEAVE_MESSAGE = '저장하지 않은 변경이 있어요. 이 화면을 나가면 바꾼 내용이 사라져요.'

let lastUid = 0
const nextUid = () => `new-${++lastUid}`

function toRows(policies: Policy[]): Row[] {
  return policies.map((policy) => ({
    uid: `policy-${policy.id}`,
    method: policy.method,
    pattern: policy.pattern,
    staleness: policy.maxStalenessSec === null ? '' : String(policy.maxStalenessSec),
    isCustomPattern: policy.isCustomPattern,
  }))
}

function toInput(rows: Row[]): PolicyInput[] {
  return rows.map((row) => ({
    method: row.method,
    pattern: row.pattern.trim(),
    maxStalenessSec: parseStaleness(row.staleness),
    isCustomPattern: row.isCustomPattern,
  }))
}

/**
 * 바꾼 내용이 있는지 비교할 문자열. 앞뒤 공백만 다른 값은 같다고 본다.
 * 입력한 글자 그대로 비교한다: 숫자로 바꿔 비교하면 잘못 쓴 값(abc → NaN → null)이 빈 칸과 같아져 저장 줄이 사라진다.
 */
const snapshot = (rows: Row[]) =>
  JSON.stringify(rows.map((row) => [row.method, row.pattern.trim(), row.staleness.trim(), row.isCustomPattern]))
const fieldKey = (uid: string, field: PolicyField) => `${uid}:${field}`
const inputId = (uid: string, field: PolicyField) => `${uid}-${field}`

/**
 * 정책 표를 바로 고치고 한 번에 저장한다 (PUT은 전체 교체).
 * - 자동 패턴은 경로가 분석에서 정해지므로 허용 staleness만, 커스텀 패턴은 경로까지 고친다.
 * - 칸 검사 시점은 다른 폼과 같다: 값이 있는 칸을 벗어날 때, 저장할 때. 한 번 검사한 칸은 고치는 즉시 다시 본다.
 * - 서버가 거절한 칸은 그 칸 아래에 표시하고, 칸을 고치면 사라진다.
 * - 저장하면 다시 분석해야 반영된다고 알리고 분석(또는 로그 올리기)으로 이끈다.
 */
export default function PolicyEditor({ project, policies }: { project: ProjectSummary; policies: Policy[] }) {
  const save = useSavePolicies(project.id)
  const [baseline, setBaseline] = useState(() => toRows(policies))
  const [rows, setRows] = useState(baseline)
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set())
  const [serverErrors, setServerErrors] = useState<ReadonlyMap<string, string>>(() => new Map())
  const [justSaved, setJustSaved] = useState(false)
  // 다음 그리기가 끝난 뒤 포커스를 옮길 칸의 id
  const focusTarget = useRef<string>(undefined)
  const hintId = useId()
  const addId = useId()
  const titleId = useId()
  const savedId = useId()

  const dirty = snapshot(rows) !== snapshot(baseline)
  const duplicates = findDuplicates(rows)
  const full = rows.length >= POLICIES_MAX

  function clientError(row: Row, index: number, field: PolicyField): string | undefined {
    if (field === 'maxStalenessSec') return validateStaleness(row.staleness) ?? undefined
    // 자동 패턴은 서버가 준 그대로라 형식을 다시 보지 않는다
    const format = row.isCustomPattern ? validatePattern(row.pattern) : null
    if (format) return format
    const earlier = duplicates.get(index)
    if (earlier === undefined) return undefined
    return earlier === row.pattern.trim() ? '이미 있는 패턴이에요.' : `이미 있는 ${earlier} 패턴과 같은 경로예요.`
  }

  function errorOf(row: Row, index: number, field: PolicyField): string | undefined {
    const key = fieldKey(row.uid, field)
    return (checked.has(key) ? clientError(row, index, field) : undefined) ?? serverErrors.get(key)
  }

  // 화면을 떠나기 전에 저장하지 않은 변경을 알린다 (앱 안 이동, 새로고침·탭 닫기)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(LEAVE_MESSAGE)) blocker.proceed()
    else blocker.reset()
  }, [blocker])
  useBeforeUnload(
    useCallback(
      (event: BeforeUnloadEvent) => {
        if (dirty) event.preventDefault()
      },
      [dirty],
    ),
  )

  // 줄을 더하거나 지운 뒤, 저장이 막힌 뒤에 포커스를 옮긴다. 저장 중에는 칸이 꺼져 있어 끝난 뒤에 옮긴다
  useEffect(() => {
    if (!focusTarget.current || save.isPending) return
    document.getElementById(focusTarget.current)?.focus()
    focusTarget.current = undefined
  })
  const setFocusTarget = (id: string) => {
    focusTarget.current = id
  }

  function update(uid: string, field: PolicyField, value: string) {
    setRows((current) =>
      current.map((row) =>
        row.uid !== uid ? row : field === 'pattern' ? { ...row, pattern: value } : { ...row, staleness: value },
      ),
    )
    const key = fieldKey(uid, field)
    if (serverErrors.has(key)) {
      setServerErrors((current) => new Map([...current].filter(([k]) => k !== key)))
    }
    setJustSaved(false)
  }

  function blur(uid: string, field: PolicyField, value: string) {
    const key = fieldKey(uid, field)
    if (value.trim() && !checked.has(key)) setChecked((current) => new Set([...current, key]))
  }

  function addRow() {
    if (full) return
    const row: Row = { uid: nextUid(), method: 'GET', pattern: '', staleness: '', isCustomPattern: true }
    setRows((current) => [...current, row])
    setJustSaved(false)
    setFocusTarget(inputId(row.uid, 'pattern'))
  }

  function removeRow(uid: string) {
    const index = rows.findIndex((row) => row.uid === uid)
    const neighbor = rows[index + 1] ?? rows[index - 1]
    setRows((current) => current.filter((row) => row.uid !== uid))
    setJustSaved(false)
    // 지운 버튼 자리에 포커스를 남긴다: 옆 줄의 삭제 버튼, 줄이 없으면 추가 버튼
    setFocusTarget(neighbor ? `${neighbor.uid}-remove` : addId)
  }

  function revert() {
    setRows(baseline)
    setChecked(new Set())
    setServerErrors(new Map())
    save.reset()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending || !dirty) return

    setChecked(new Set(rows.flatMap((row) => FIELDS.map((field) => fieldKey(row.uid, field)))))
    const firstError = rows
      .flatMap((row, index) =>
        FIELDS.filter((field) => clientError(row, index, field)).map((field) => [row, field] as const),
      )
      .at(0)
    if (firstError) {
      setFocusTarget(focusableId(firstError[0], firstError[1]))
      return
    }

    const sent = rows
    setServerErrors(new Map())
    save.mutate(toInput(sent), {
      onSuccess: (saved) => {
        const next = toRows(saved)
        setBaseline(next)
        setRows(next)
        setChecked(new Set())
        setJustSaved(true)
        // 누른 저장 버튼이 사라지므로 포커스를 결과 안내로 옮긴다
        setFocusTarget(savedId)
      },
      onError: (error) => {
        const found = readServerFieldErrors(error).filter(({ index }) => sent[index])
        setServerErrors(
          new Map(found.map(({ index, field }) => [fieldKey(sent[index].uid, field), SERVER_FIELD_MESSAGES[field]])),
        )
        if (found.length > 0) setFocusTarget(focusableId(sent[found[0].index], found[0].field))
      },
    })
  }

  const fieldErrorCount = serverErrors.size
  const formError = save.isError
    ? fieldErrorCount > 0
      ? '저장하지 못했어요. 표시한 칸을 고쳐 주세요.'
      : save.error instanceof ApiError
        ? save.error.message
        : '정책을 저장하지 못했어요.'
    : null

  return (
    <section className="stack policies" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title">
        엔드포인트 정책
      </h2>
      <dl className="policy-terms">
        <div>
          <dt>허용 staleness</dt>
          <dd>
            캐시가 원본보다 늦어도 괜찮은 시간이에요. 추천 TTL은 이 시간을 넘지 않아요. 비우면 제한 없이 분석해요.
          </dd>
        </div>
        <div>
          <dt>커스텀 패턴</dt>
          <dd>자동 규칙(숫자 → :id 등)이 묶지 못하는 경로를 직접 묶어요. 자동 규칙보다 먼저 쓰여요.</dd>
        </div>
      </dl>

      <form className="stack policy-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="policy-form__fields" disabled={save.isPending}>
          <legend className="sr-only">정책 편집</legend>
          <table className="data-table policy-table">
            <thead>
              <tr>
                <th scope="col">패턴</th>
                <th scope="col">허용 staleness</th>
                <th scope="col">구분</th>
                <th scope="col">
                  <span className="sr-only">삭제</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="policy-table__empty">
                    아직 정한 정책이 없어요. 정책이 없어도 자동으로 묶인 패턴으로 분석해요.
                  </td>
                </tr>
              )}
              {rows.map((row, index) => (
                <PolicyRow
                  key={row.uid}
                  row={row}
                  index={index}
                  hintId={hintId}
                  patternError={errorOf(row, index, 'pattern')}
                  stalenessError={errorOf(row, index, 'maxStalenessSec')}
                  onChange={update}
                  onBlur={blur}
                  onRemove={removeRow}
                />
              ))}
            </tbody>
          </table>

          <div className="policy-add">
            <button type="button" id={addId} className="button" onClick={addRow} disabled={full}>
              패턴 추가
            </button>
            <p id={hintId} className="policy-add__hint">
              {full ? (
                `정책은 ${POLICIES_MAX}개까지 저장할 수 있어요.`
              ) : (
                <>
                  패턴은 /로 시작하고, 바뀌는 구간은 :이름으로 써요. 예: <code>/posts/:slug</code>는{' '}
                  <code>/posts/hello-world</code>를 묶어요.
                </>
              )}
            </p>
          </div>
        </fieldset>

        {(dirty || save.isPending || formError) && (
          <div className="save-bar">
            {formError ? (
              <div className="notice notice--error" role="alert">
                <p>{formError}</p>
              </div>
            ) : (
              <p className="save-bar__status">저장하지 않은 변경이 있어요. 저장해야 분석에 쓰여요.</p>
            )}
            <div className="save-bar__actions">
              <button type="button" className="button" onClick={revert} disabled={save.isPending}>
                변경 취소
              </button>
              <button
                type="submit"
                className="button button--primary"
                disabled={save.isPending}
                aria-busy={save.isPending || undefined}
              >
                {save.isPending && <span className="spinner" aria-hidden="true" />}
                {save.isPending ? '저장 중…' : '저장'}
              </button>
            </div>
          </div>
        )}
        {justSaved && !dirty && <SavedNext id={savedId} project={project} />}
      </form>
    </section>
  )
}

/** 저장이 막힌 칸으로 포커스를 옮길 곳. 자동 패턴은 경로 칸이 없어 staleness 칸으로 */
function focusableId(row: Row, field: PolicyField): string {
  return field === 'pattern' && !row.isCustomPattern ? inputId(row.uid, 'maxStalenessSec') : inputId(row.uid, field)
}

interface RowProps {
  row: Row
  index: number
  hintId: string
  patternError?: string
  stalenessError?: string
  onChange: (uid: string, field: PolicyField, value: string) => void
  onBlur: (uid: string, field: PolicyField, value: string) => void
  onRemove: (uid: string) => void
}

function PolicyRow({ row, index, hintId, patternError, stalenessError, onChange, onBlur, onRemove }: RowProps) {
  const patternId = inputId(row.uid, 'pattern')
  const stalenessId = inputId(row.uid, 'maxStalenessSec')
  const name = row.pattern.trim() ? `${row.method} ${row.pattern.trim()}` : `새 패턴 (${index + 1}번째 줄)`
  const staleness = validateStaleness(row.staleness) ? null : parseStaleness(row.staleness)
  const readable = staleness === null ? null : readableSeconds(staleness)

  return (
    <tr className="policy-row">
      <td className="policy-row__pattern">
        <div className="policy-pattern">
          <span className="policy-pattern__method">{row.method}</span>
          {row.isCustomPattern ? (
            <input
              id={patternId}
              className="input policy-pattern__input"
              value={row.pattern}
              autoComplete="off"
              spellCheck={false}
              aria-label={`패턴 (${index + 1}번째 줄)`}
              aria-invalid={patternError ? true : undefined}
              aria-describedby={patternError ? `${patternId}-error` : hintId}
              onChange={(event) => onChange(row.uid, 'pattern', event.target.value)}
              onBlur={(event) => onBlur(row.uid, 'pattern', event.target.value)}
            />
          ) : (
            <code className="policy-pattern__text">{row.pattern}</code>
          )}
        </div>
        {patternError && (
          <p id={`${patternId}-error`} className="field-error">
            {patternError}
          </p>
        )}
      </td>
      <td className="policy-row__staleness">
        <div className="policy-staleness">
          {/* 좁은 화면에서는 표 머리가 숨어서 칸 이름을 앞에 붙인다 */}
          <span className="policy-staleness__label" aria-hidden="true">
            허용 staleness
          </span>
          <input
            id={stalenessId}
            className="input policy-staleness__input"
            value={row.staleness}
            inputMode="numeric"
            autoComplete="off"
            placeholder="제한 없음"
            aria-label={`${name} 허용 staleness (초)`}
            aria-invalid={stalenessError ? true : undefined}
            aria-describedby={stalenessError ? `${stalenessId}-error` : undefined}
            onChange={(event) => onChange(row.uid, 'maxStalenessSec', event.target.value)}
            onBlur={(event) => onBlur(row.uid, 'maxStalenessSec', event.target.value)}
          />
          <span className="policy-staleness__unit" aria-hidden="true">
            초
          </span>
          <span className="policy-staleness__readable">{readable}</span>
        </div>
        {stalenessError && (
          <p id={`${stalenessId}-error`} className="field-error">
            {stalenessError}
          </p>
        )}
      </td>
      <td className="policy-row__kind">{row.isCustomPattern ? '커스텀' : '자동'}</td>
      <td className="policy-row__remove">
        <button
          type="button"
          id={`${row.uid}-remove`}
          className="icon-button"
          aria-label={`${name} 삭제`}
          title="삭제"
          onClick={() => onRemove(row.uid)}
        >
          <Icon name="close" />
        </button>
      </td>
    </tr>
  )
}

/** 저장한 뒤 할 일: 정책은 분석할 때 스냅샷으로 쓰여서, 바꾼 뒤에는 다시 분석해야 결과가 바뀐다 */
function SavedNext({ id, project }: { id: string; project: ProjectSummary }) {
  const analysisPath = `/projects/${project.id}/analysis`
  return (
    <p id={id} className="next-step" role="status" tabIndex={-1}>
      {project.latestAnalysisId !== null ? (
        <span>
          저장했어요. 바꾼 정책은 다시 분석해야 결과에 반영돼요. <Link to={analysisPath}>다시 분석하기</Link>
        </span>
      ) : project.uploadCount > 0 ? (
        <span>
          저장했어요. 분석을 실행하면 이 정책이 쓰여요. <Link to={analysisPath}>분석하러 가기</Link>
        </span>
      ) : (
        <span>
          저장했어요. 로그를 올리고 분석하면 이 정책이 쓰여요.{' '}
          <Link to={`/projects/${project.id}/logs`}>로그 올리기</Link>
        </span>
      )}
    </p>
  )
}
