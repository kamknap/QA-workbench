import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, type NewTestCase, type SaveBugReport } from "@/lib/api"
import type {
  BugReport,
  BugStatus,
  Project,
  ProjectAsset,
  Requirement,
  RequirementTestLink,
  TestCase,
} from "@/lib/schemas"

export const qk = {
  projects: ["projects"] as const,
  assets: (pid: string) => ["assets", pid] as const,
  bugReports: (pid: string) => ["bug-reports", pid] as const,
  bugHistory: (bugId: string) => ["bug-history", bugId] as const,
  requirements: (pid: string) => ["requirements", pid] as const,
  testCases: (pid: string) => ["test-cases", pid] as const,
  links: (pid: string) => ["links", pid] as const,
  reviews: (pid: string) => ["reviews", pid] as const,
  generatedCode: (pid: string) => ["generated-code", pid] as const,
  debugSessions: (pid: string) => ["debug-sessions", pid] as const,
  apiSuites: (pid: string) => ["api-suites", pid] as const,
  testDataSets: (pid: string) => ["test-data-sets", pid] as const,
  regressionRuns: (pid: string) => ["regression-runs", pid] as const,
  reviewScores: (pid: string) => ["review-scores", pid] as const,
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
    // Add it to the cache before callers navigate to it, then refetch.
    onSuccess: (p) => {
      qc.setQueryData<Project[]>(qk.projects, (list = []) => [...list, p])
      return qc.invalidateQueries({ queryKey: qk.projects })
    },
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: (_v, id) => {
      qc.removeQueries({ queryKey: qk.assets(id) })
      qc.removeQueries({ queryKey: qk.requirements(id) })
      qc.removeQueries({ queryKey: qk.bugReports(id) })
      qc.removeQueries({ queryKey: qk.testCases(id) })
      qc.removeQueries({ queryKey: qk.links(id) })
      qc.removeQueries({ queryKey: qk.reviews(id) })
      qc.removeQueries({ queryKey: qk.generatedCode(id) })
      qc.removeQueries({ queryKey: qk.debugSessions(id) })
      qc.removeQueries({ queryKey: qk.apiSuites(id) })
      qc.removeQueries({ queryKey: qk.testDataSets(id) })
      qc.removeQueries({ queryKey: qk.regressionRuns(id) })
      qc.removeQueries({ queryKey: qk.reviewScores(id) })
      return qc.invalidateQueries({ queryKey: qk.projects })
    },
  })
}

export const useAssets = (pid: string) =>
  useQuery({ queryKey: qk.assets(pid), queryFn: () => api.listAssets(pid), enabled: !!pid })

export function useUploadAsset(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { file: Blob; caption: string }) => api.uploadAsset(pid, v.file, v.caption),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.assets(pid) }),
  })
}

export function useUpdateAssetCaption(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; caption: string }) => api.updateAssetCaption(v.id, v.caption),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.assets(pid) }),
  })
}

export function useDeleteAsset(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (asset: ProjectAsset) => api.deleteAsset(asset),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.assets(pid) }),
  })
}

export const useBugReports = (pid: string) =>
  useQuery({ queryKey: qk.bugReports(pid), queryFn: () => api.listBugReports(pid), enabled: !!pid })

export function useSaveBugReport(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: Omit<SaveBugReport, "projectId">) =>
      api.saveBugReport({ ...v, projectId: pid }),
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

export function useSetBugStatus(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; status: BugStatus }) => api.setBugStatus(v.id, v.status),
    onSuccess: (bug) => {
      qc.setQueryData<BugReport[]>(qk.bugReports(pid), (list) =>
        list?.map((b) => (b.id === bug.id ? bug : b)),
      )
      void qc.invalidateQueries({ queryKey: qk.bugReports(pid) })
      void qc.invalidateQueries({ queryKey: qk.bugHistory(bug.id) })
    },
  })
}

export const useBugStatusHistory = (bugId: string | null) =>
  useQuery({
    queryKey: qk.bugHistory(bugId ?? ""),
    queryFn: () => api.bugStatusHistory(bugId!),
    enabled: !!bugId,
  })

export const useRequirements = (pid: string) =>
  useQuery({
    queryKey: qk.requirements(pid),
    queryFn: () => api.listRequirements(pid),
    enabled: !!pid,
  })

export function useSaveRequirement(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (r: Omit<Requirement, "id"> & { id?: string }) => api.saveRequirement(r),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.requirements(pid) }),
  })
}

export function useAddRequirement(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { title: string; body: string }) => api.addRequirement(pid, v.title, v.body),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.requirements(pid) }),
  })
}

export function useDeleteRequirement(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteRequirement(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.requirements(pid) })
      qc.invalidateQueries({ queryKey: qk.links(pid) })
    },
  })
}

// ---- test cases and requirement links (SPEC 5.3a) ----

export const useTestCases = (pid: string) =>
  useQuery({ queryKey: qk.testCases(pid), queryFn: () => api.listTestCases(pid), enabled: !!pid })

function useInvalidateTestCases(pid: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.testCases(pid) }),
      qc.invalidateQueries({ queryKey: qk.links(pid) }),
    ])
}

export function useCreateTestCases(pid: string) {
  const onSuccess = useInvalidateTestCases(pid)
  return useMutation({
    mutationFn: (cases: NewTestCase[]) => api.createTestCases(pid, cases),
    onSuccess,
  })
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
  return useMutation({
    mutationFn: (ids: string[]) => api.deleteTestCases(ids),
    onSuccess,
  })
}

export const useLinks = (pid: string) =>
  useQuery({ queryKey: qk.links(pid), queryFn: () => api.listLinks(pid), enabled: !!pid })

/** Links or unlinks one pair, updating the cached links right away. */
export function useToggleLink(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { link: RequirementTestLink; linked: boolean }) =>
      api.setLink(pid, v.link, v.linked),
    onMutate: ({ link, linked }) => {
      const same = (l: RequirementTestLink) =>
        l.requirementId === link.requirementId && l.testCaseId === link.testCaseId
      qc.setQueryData<RequirementTestLink[]>(qk.links(pid), (list = []) =>
        linked ? [...list.filter((l) => !same(l)), link] : list.filter((l) => !same(l)),
      )
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.links(pid) }),
        qc.invalidateQueries({ queryKey: qk.testCases(pid) }),
      ]),
  })
}

export const useUsage = () => useQuery({ queryKey: qk.usage, queryFn: api.usageToday })

// ---- requirement reviews (SPEC 5.5) ---------------------------------------------

export const useReviews = (pid: string) =>
  useQuery({ queryKey: qk.reviews(pid), queryFn: () => api.listReviews(pid), enabled: !!pid })

export const useReviewScores = (pid: string) =>
  useQuery({
    queryKey: qk.reviewScores(pid),
    queryFn: () => api.listReviewScores(pid),
    enabled: !!pid,
  })

function useInvalidateReviews(pid: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.reviews(pid) }),
      qc.invalidateQueries({ queryKey: qk.reviewScores(pid) }),
    ])
}

export function useSaveReview(pid: string) {
  const onSuccess = useInvalidateReviews(pid)
  return useMutation({ mutationFn: api.saveReview, onSuccess })
}

export function useLinkReview(pid: string) {
  const onSuccess = useInvalidateReviews(pid)
  return useMutation({
    mutationFn: (v: { id: string; requirementId: string }) => api.linkReview(v.id, v.requirementId),
    onSuccess,
  })
}

export function useDeleteReview(pid: string) {
  const onSuccess = useInvalidateReviews(pid)
  return useMutation({ mutationFn: (id: string) => api.deleteReview(id), onSuccess })
}

// ---- generated code (SPEC 5.6) ------------------------------------------------

export const useGeneratedCode = (pid: string) =>
  useQuery({
    queryKey: qk.generatedCode(pid),
    queryFn: () => api.listGeneratedCode(pid),
    enabled: !!pid,
  })

export function useSaveGeneratedCode(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.saveGeneratedCode,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.generatedCode(pid) }),
  })
}

export function useDeleteGeneratedCode(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteGeneratedCode,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.generatedCode(pid) }),
  })
}

export const useDebugSessions = (pid: string) =>
  useQuery({
    queryKey: qk.debugSessions(pid),
    queryFn: () => api.listDebugSessions(pid),
    enabled: !!pid,
  })

export function useSaveDebugSession(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.saveDebugSession,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.debugSessions(pid) }),
  })
}

export function useDeleteDebugSession(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteDebugSession,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.debugSessions(pid) }),
  })
}

export const useApiSuites = (pid: string) =>
  useQuery({
    queryKey: qk.apiSuites(pid),
    queryFn: () => api.listApiSuites(pid),
    enabled: !!pid,
  })

export function useSaveApiSuite(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.saveApiSuite,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.apiSuites(pid) }),
  })
}

export function useDeleteApiSuite(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteApiSuite,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.apiSuites(pid) }),
  })
}

export const useTestDataSets = (pid: string) =>
  useQuery({
    queryKey: qk.testDataSets(pid),
    queryFn: () => api.listTestDataSets(pid),
    enabled: !!pid,
  })

export function useSaveTestDataSet(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.saveTestDataSet,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.testDataSets(pid) }),
  })
}

export function useDeleteTestDataSet(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteTestDataSet,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.testDataSets(pid) }),
  })
}

export const useRegressionRuns = (pid: string) =>
  useQuery({
    queryKey: qk.regressionRuns(pid),
    queryFn: () => api.listRegressionRuns(pid),
    enabled: !!pid,
  })

export function useSaveRegressionRun(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.saveRegressionRun,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.regressionRuns(pid) }),
  })
}

export function useDeleteRegressionRun(pid: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteRegressionRun,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.regressionRuns(pid) }),
  })
}
