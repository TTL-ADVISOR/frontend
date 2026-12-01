import { Link, Outlet, useMatches, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { ErrorMessage, Loading } from '../components/QueryState'
import { useProject } from '../features/projects/queries'
import { formatDateTime } from '../lib/format'

/** 하위 화면 이름. 라우트의 handle.crumb로 정한다 */
interface CrumbHandle {
  crumb?: string
}

/**
 * 프로젝트 워크스페이스: 위치 표시와 제목은 여기서, 내용(개요·로그·설정)은 하위 화면에서 그린다.
 * 메뉴는 사이드바에 있다.
 */
export default function ProjectLayout() {
  const projectId = Number(useParams().projectId)
  const project = useProject(projectId)
  // 하위 화면 단계 (예: 분석 / 엔드포인트). 마지막만 지금 위치이고 나머지는 링크다
  const crumbs = useMatches().flatMap((match) => {
    const label = (match.handle as CrumbHandle | undefined)?.crumb
    return label ? [{ label, to: match.pathname }] : []
  })

  if (project.isPending) return <Loading />
  if (project.isError) {
    if (project.error instanceof ApiError && project.error.status === 404) {
      return (
        <section className="stack">
          <h1>프로젝트를 찾을 수 없어요</h1>
          <Link to="/projects">프로젝트 목록으로</Link>
        </section>
      )
    }
    return <ErrorMessage error={project.error} onRetry={() => project.refetch()} />
  }

  return (
    <section className="stack page workspace">
      <header className="page-head">
        <nav aria-label="현재 위치" className="breadcrumb">
          <ol>
            <li>
              <Link to="/projects">프로젝트</Link>
            </li>
            <li aria-current={crumbs.length ? undefined : 'page'}>
              {crumbs.length ? <Link to={`/projects/${projectId}`}>{project.data.name}</Link> : project.data.name}
            </li>
            {crumbs.map((crumb, i) =>
              i === crumbs.length - 1 ? (
                <li key={crumb.to} aria-current="page">
                  {crumb.label}
                </li>
              ) : (
                <li key={crumb.to}>
                  <Link to={crumb.to}>{crumb.label}</Link>
                </li>
              ),
            )}
          </ol>
        </nav>
        <h1 className="page-head__title">{project.data.name}</h1>
        <p className="muted page-head__meta">
          <time dateTime={project.data.createdAt}>{formatDateTime(project.data.createdAt)}</time>에 만듦 · 업로드{' '}
          {project.data.uploadCount}개
        </p>
      </header>
      {/* 프로젝트가 바뀌면 고른 업로드 같은 화면 상태를 새로 시작한다 */}
      <Outlet key={projectId} />
    </section>
  )
}
