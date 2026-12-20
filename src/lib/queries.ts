import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/mock-api"
import type {
  BugReportDraft,
  Project,
  Requirement,
  RequirementTestLink,
  TestCase,
} from "@/lib/schemas"

export const qk = {
  projects: ["projects"] as const,
  assets: (pid: string) => ["assets", pid] as const,
  bugReports: (pid: string) => ["bug-reports", pid] as const,
  requirements: (pid: string) => ["requirements", pid] as const,
  testCases: (pid: string) => ["test-cases", pid] as const,
  links: ["links"] as const,
  usage: ["usage"] as const,
}

export const useProjects = () => useQuery({ queryKey: qk.projects, queryFn: api.listProjects })

export function useSaveProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (p: Project) => api.saveProject(p),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.projects }),
  })
}

export function useCreateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.createProject(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.projects }),
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.projects }),
  })
}

export const useAssets = (pid: string) =>
  useQuery({ queryKey: qk.assets(pid), queryFn: () => api.listAssets(pid) })

export function useDeleteAsset(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteAsset(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.assets(pid) }),
  })
}

export const useBugReports = (pid: string) =>
  useQuery({ queryKey: qk.bugReports(pid), queryFn: () => api.listBugReports(pid) })

export function useSaveBugReport(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { rawNotes: string; draft: BugReportDraft }) =>
      api.saveBugReport(pid, v.rawNotes, v.draft),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.bugReports(pid) }),
  })
}

export function useDeleteBugReport(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteBugReport(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.bugReports(pid) }),
  })
}

export const useRequirements = (pid: string) =>
  useQuery({ queryKey: qk.requirements(pid), queryFn: () => api.listRequirements(pid) })

export function useSaveRequirement(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (r: Omit<Requirement, "id"> & { id?: string }) => api.saveRequirement(r),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.requirements(pid) }),
  })
}

export function useDeleteRequirement(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteRequirement(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.requirements(pid) })
      qc.invalidateQueries({ queryKey: qk.links })
    },
  })
}

export const useTestCases = (pid: string) =>
  useQuery({ queryKey: qk.testCases(pid), queryFn: () => api.listTestCases(pid) })

export function useSaveTestCases(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (cases: TestCase[]) => api.saveTestCases(cases),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.testCases(pid) })
      qc.invalidateQueries({ queryKey: qk.links })
    },
  })
}

function useInvalidateTestCases(pid: string) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: qk.testCases(pid) })
    qc.invalidateQueries({ queryKey: qk.links })
  }
}

export function useUpdateTestCase(pid: string) {
  const onSuccess = useInvalidateTestCases(pid)
  return useMutation({
    mutationFn: (v: { tc: TestCase; requirementIds: string[] }) =>
      api.updateTestCase(v.tc, v.requirementIds),
    onSuccess,
  })
}

export function useSetTestCaseStatus(pid: string) {
  const onSuccess = useInvalidateTestCases(pid)
  return useMutation({
    mutationFn: (v: { ids: string[]; status: TestCase["status"] }) =>
      api.setTestCaseStatus(v.ids, v.status),
    onSuccess,
  })
}

export function useDeleteTestCases(pid: string) {
  const onSuccess = useInvalidateTestCases(pid)
  return useMutation({ mutationFn: (ids: string[]) => api.deleteTestCases(ids), onSuccess })
}

export const useLinks = () => useQuery({ queryKey: qk.links, queryFn: api.listLinks })

export function useSetLinks() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (links: RequirementTestLink[]) => api.setLinks(links),
    onMutate: (links) => qc.setQueryData(qk.links, links),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.links }),
  })
}

export const useUsage = () => useQuery({ queryKey: qk.usage, queryFn: api.usageToday })
