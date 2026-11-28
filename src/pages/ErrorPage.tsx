import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { ApiError } from '../api/client'
import { UNKNOWN_ERROR_MESSAGE } from '../api/messages'

/** 렌더링 중 예상하지 못한 오류가 나면 보여 주는 화면. */
export default function ErrorPage() {
  const error = useRouteError()
  const message =
    error instanceof ApiError
      ? error.message
      : isRouteErrorResponse(error)
        ? `${error.status} ${error.statusText}`
        : UNKNOWN_ERROR_MESSAGE

  return (
    <section role="alert">
      <h1>문제가 생겼어요</h1>
      <p>{message}</p>
      <Link to="/projects">프로젝트 목록으로</Link>
    </section>
  )
}
