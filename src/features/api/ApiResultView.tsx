import { BookPlus, Check, Download } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import type { ApiCategory, ApiTestCase } from "@shared/tasks.ts"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { concretePath } from "@/lib/api-spec"
import {
  apiCasesToTestCases,
  apiSuiteToMarkdown,
  assertionText,
  undocumentedStatus,
} from "@/lib/api-tests"
import { zipFiles } from "@/lib/codegen"
import { pyIdent } from "@/lib/exporters"
import { toPostmanCollection } from "@/lib/exporters/postman"
import { API_REQUIREMENTS, toPytestRequests } from "@/lib/exporters/pytest-requests"
import { useCreateTestCases } from "@/lib/queries"
import { cn } from "@/lib/utils"
import type { ShownSuite } from "./ApiPage"
import { MethodLabel } from "./OperationPicker"

const CATEGORY_TONE: Record<ApiCategory, string> = {
  positive: "bg-ok/15 text-ok",
  validation: "bg-warn/15 text-warn",
  auth: "bg-accent text-accent-foreground",
  boundary: "bg-secondary text-foreground",
  not_found: "bg-secondary text-foreground",
  other: "bg-secondary text-foreground",
}

function download(data: BlobPart, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/**
 * A generated API suite (SPEC 5.8): cases grouped by operation, Postman and
 * pytest exports built in code, Markdown copy and "Add to test case library".
 * Model text is rendered as text, never as HTML.
 */
export function ApiResultView({ suite, projectId }: { suite: ShownSuite; projectId: string }) {
  const { t, tp } = useI18n()
  const create = useCreateTestCases(projectId)
  const [added, setAdded] = useState(false)
  const cases = suite.result.testCases
  const exp = { name: suite.title, baseUrl: suite.baseUrl, testCases: cases }
  const slug = pyIdent(suite.title, 40).replace(/_/g, "-")
  const statuses = new Map(suite.operations.map((o) => [o.id, o.statuses]))

  const groups = new Map<string, ApiTestCase[]>()
  for (const c of cases) {
    const key = `${c.method} ${c.path}`
    groups.set(key, [...(groups.get(key) ?? []), c])
  }

  const addToLibrary = () =>
    create.mutate(apiCasesToTestCases(cases, suite.baseUrl, suite.lang), {
      onSuccess: () => {
        setAdded(true)
        toast.success(tp("api.addedToLibrary", cases.length))
      },
      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
    })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="api-result">
      <Panel
        surface="raised"
        title={suite.title}
        actions={
          <span className="text-[12px] text-muted-foreground" data-testid="api-case-count">
            {tp("api.caseCount", cases.length)}
          </span>
        }
      >
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                download(
                  JSON.stringify(toPostmanCollection(exp), null, 2),
                  "application/json",
                  `${slug}.postman_collection.json`,
                )
              }
              data-testid="api-download-postman"
            >
              <Download aria-hidden /> {t("api.downloadPostman")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                download(
                  zipFiles(
                    [
                      { path: "test_api.py", content: toPytestRequests(exp) },
                      { path: "requirements.txt", content: API_REQUIREMENTS },
                    ],
                    `${slug}-api-tests`,
                  ) as BlobPart,
                  "application/zip",
                  `${slug}-api-tests.zip`,
                )
              }
              data-testid="api-download-pytest"
            >
              <Download aria-hidden /> {t("api.downloadPytest")}
            </Button>
            <CopyButton
              label={t("api.copyMarkdown")}
              getText={() => apiSuiteToMarkdown({ ...exp, notes: suite.result.notes }, suite.lang)}
              variant="outline"
              data-testid="api-copy-markdown"
            />
            <Button
              size="sm"
              onClick={addToLibrary}
              disabled={added || create.isPending}
              data-testid="api-add-library"
            >
              {added ? <Check aria-hidden /> : <BookPlus aria-hidden />}
              {added ? t("api.addedShort") : t("api.addToLibrary")}
            </Button>
          </div>
          {suite.baseUrl && (
            <p className="text-[12px] text-muted-foreground">
              {t("api.baseUrl")}: <code className="font-mono">{suite.baseUrl}</code>
            </p>
          )}
          {suite.result.notes.length > 0 && (
            <ul
              className="grid list-disc gap-1 pl-5 text-[13px] text-muted-foreground"
              data-testid="api-notes"
            >
              {suite.result.notes.map((n, i) => (
                <li key={i} className="break-words">
                  {n}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {[...groups].map(([op, list]) => (
        <section
          key={op}
          className="grid gap-2"
          aria-label={op}
          data-testid="api-group"
          data-op-id={op}
        >
          <h3 className="flex min-w-0 items-center gap-1.5 px-1">
            <MethodLabel method={list[0]!.method} className="w-auto" />
            <span className="min-w-0 font-mono text-[13px] font-medium break-all">
              {list[0]!.path}
            </span>
          </h3>
          {list.map((c, i) => (
            <CaseCard key={i} c={c} undocumented={undocumentedStatus(c, statuses.get(op))} />
          ))}
        </section>
      ))}
    </div>
  )
}

function CaseCard({ c, undocumented }: { c: ApiTestCase; undocumented: boolean }) {
  const { t } = useI18n()
  const request = [
    `${c.method} ${concretePath(c)}${c.query.length > 0 ? `?${c.query.map((q) => `${q.name}=${q.value}`).join("&")}` : ""}`,
    ...c.headers.map((h) => `${h.name}: ${h.value}`),
    ...(c.body.trim() !== "" ? ["", c.body] : []),
  ].join("\n")
  return (
    <article
      className="grid gap-2 rounded-2xl bg-raised p-3 ring-1 ring-border"
      data-testid="api-case"
      data-category={c.category}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap",
            CATEGORY_TONE[c.category],
          )}
          data-testid="api-case-category"
        >
          {t(`api.category.${c.category}`)}
        </span>
        <h4 className="min-w-0 flex-1 text-sm font-medium break-words">{c.title}</h4>
        <span
          className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-mono text-[12px]"
          data-testid="api-case-status"
        >
          {c.expectedStatus}
        </span>
      </div>
      {undocumented && (
        <p className="text-[12px] text-warn" data-testid="api-case-undocumented">
          {t("api.undocumentedStatus", { status: c.expectedStatus })}
        </p>
      )}
      <pre
        className="max-h-48 overflow-auto rounded-xl bg-field p-2.5 font-mono text-[12px] whitespace-pre-wrap ring-1 ring-input"
        aria-label={t("api.request")}
      >
        {request}
      </pre>
      {c.assertions.length > 0 && (
        <ul className="grid gap-0.5 text-[12.5px]" aria-label={t("api.assertions")}>
          {c.assertions.map((a, i) => (
            <li key={i} className="font-mono break-words">
              ✓ {assertionText(a)}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
