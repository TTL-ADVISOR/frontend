import { useParams } from 'react-router'
import { ErrorMessage } from '../components/QueryState'
import { SkeletonRows } from '../components/Skeleton'
import PolicyEditor from '../features/policies/PolicyEditor'
import { usePolicies } from '../features/policies/queries'
import { useProject } from '../features/projects/queries'

/** 정책: 패턴별 허용 staleness와 커스텀 패턴을 고친다 */
export default function ProjectPoliciesPage() {
  const projectId = Number(useParams().projectId)
  // 프로젝트는 위 레이아웃이 불러오기를 끝낸 뒤에만 이 화면이 그려진다
  const project = useProject(projectId)
  const policies = usePolicies(projectId)

  if (policies.isPending || !project.data) return <SkeletonRows label="정책을 불러오는 중…" />
  if (policies.isError) return <ErrorMessage error={policies.error} onRetry={() => policies.refetch()} />
  return <PolicyEditor project={project.data} policies={policies.data} />
}
