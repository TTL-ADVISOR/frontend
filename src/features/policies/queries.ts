import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listPolicies, savePolicies, type PolicyInput } from '../../api/policies'

export const policyKeys = {
  list: (projectId: number) => ['projects', projectId, 'policies'] as const,
}

export function usePolicies(projectId: number) {
  return useQuery({ queryKey: policyKeys.list(projectId), queryFn: () => listPolicies(projectId) })
}

/** 정책 전체를 바꾼다. 응답이 저장된 목록이라 다시 불러오지 않고 그대로 캐시에 넣는다 */
export function useSavePolicies(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (policies: PolicyInput[]) => savePolicies(projectId, policies),
    onSuccess: (saved) => queryClient.setQueryData(policyKeys.list(projectId), saved),
  })
}
