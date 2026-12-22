import { Download, Stethoscope } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { type CodeFile, type CodegenTarget, TARGET_INFO } from "@shared/codegen.ts"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { runSteps, zipFiles } from "@/lib/codegen"
import { cn } from "@/lib/utils"
import { CodeView } from "./CodeView"

function downloadZip(files: CodeFile[], root: string) {
  const bytes = zipFiles(files, root)
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `${root}.zip`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Generated files in tabs (copy each, download all as ZIP), warnings and assumptions. */
export function CodeResultView({
  files,
  assumptions,
  locatorWarnings,
  target,
  zipName,
}: {
  files: CodeFile[]
  assumptions: string[]
  locatorWarnings: string[]
  target: CodegenTarget
  zipName: string
}) {
  const steps = runSteps(target)
  const navigate = useNavigate()
  const { t, tp } = useI18n()
  const firstTest = files.find((f) => f.path.includes("test_")) ?? files[0]!
  const [tab, setTab] = useState(firstTest.path)
  const active = files.find((f) => f.path === tab) ?? firstTest

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="code-result">
      <Panel
        surface="raised"
        title={tp("code.files", files.length)}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadZip(files, zipName)}
            data-testid="download-zip"
          >
            <Download aria-hidden /> {t("code.downloadZip")}
          </Button>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <div
            role="tablist"
            aria-label={t("code.fileTabs")}
            className="flex flex-wrap gap-1 rounded-[11px] bg-secondary p-[3px]"
          >
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                role="tab"
                id={`file-tab-${f.path}`}
                aria-selected={f.path === active.path}
                aria-controls="code-file-panel"
                onClick={() => setTab(f.path)}
                className={cn(
                  "rounded-[9px] px-2.5 py-1 font-mono text-[12px] text-muted-foreground hover:text-foreground",
                  f.path === active.path && "bg-background text-foreground shadow-sm",
                )}
                data-testid={`file-tab-${f.path}`}
              >
                {f.path}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="code-file-panel"
            aria-labelledby={`file-tab-${active.path}`}
            className="grid grid-cols-[minmax(0,1fr)] gap-2"
          >
            <div className="flex flex-wrap justify-end gap-1">
              <CopyButton
                label={t("code.copyFile")}
                aria-label={t("code.copyFileNamed", { path: active.path })}
                getText={() => active.content}
                data-testid="copy-file"
              />
              {active.path.endsWith(".py") && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("code.debugThisNamed", { path: active.path })}
                  onClick={() =>
                    navigate("/debug", {
                      state: { code: active.content, platform: TARGET_INFO[target].platform },
                    })
                  }
                  data-testid="debug-this"
                >
                  <Stethoscope aria-hidden /> {t("code.debugThis")}
                </Button>
              )}
            </div>
            <CodeView
              key={active.path}
              code={active.content}
              language={active.path.endsWith(".py") ? "python" : "markup"}
              label={active.path}
            />
          </div>
        </div>
      </Panel>

      {locatorWarnings.length > 0 && (
        <Panel surface="raised" title={t("code.locatorWarnings")}>
          <ul className="grid gap-1.5 text-sm" data-testid="locator-warnings">
            {locatorWarnings.map((w, i) => (
              <li key={i} className="break-words">
                {w}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {assumptions.length > 0 && (
        <Panel surface="raised" title={t("code.assumptions")}>
          <ul className="grid list-disc gap-1.5 pl-5 text-sm" data-testid="code-assumptions">
            {assumptions.map((a, i) => (
              <li key={i} className="break-words">
                {a}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        surface="raised"
        title={t("code.howToRun")}
        actions={<CopyButton label={t("code.copyFile")} getText={() => steps} />}
      >
        <pre
          className="overflow-x-auto rounded-xl bg-field p-3 font-mono text-[12.5px] ring-1 ring-input"
          data-testid="code-run-steps"
        >
          {steps}
        </pre>
      </Panel>
    </div>
  )
}
