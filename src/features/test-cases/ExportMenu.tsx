import { Download, FileCode2, FileSpreadsheet, FileTerminal, FileText } from "lucide-react"
import { toast } from "sonner"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  exportFileName,
  testCasesToCsv,
  testCasesToGherkin,
  testCasesToMarkdown,
  pytestFileName,
  testCasesToPytest,
} from "@/lib/exporters"
import type { Requirement, TestCase } from "@/lib/schemas"

type Format = "csv" | "feature" | "md" | "py"

const MIME: Record<Format, string> = {
  csv: "text/csv;charset=utf-8",
  feature: "text/plain;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  py: "text/x-python;charset=utf-8",
}

function download(text: string, fileName: string, format: Format) {
  const url = URL.createObjectURL(new Blob([text], { type: MIME[format] }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/**
 * Export test cases as a file (SPEC 5.4): the selected ones, or all that the
 * filters show. Content follows the AI output language, like the other exports.
 */
export function ExportMenu({
  cases,
  selectedCount,
  requirements,
  projectName,
}: {
  cases: () => TestCase[]
  /** 0 when the export covers the filtered list. */
  selectedCount: number
  requirements: Pick<Requirement, "key" | "title">[]
  projectName: string
}) {
  const { t, tp } = useI18n()
  const { lang } = useOutputLanguage()

  const run = (format: Format) => {
    const list = cases()
    const text =
      format === "csv"
        ? testCasesToCsv(list, lang)
        : format === "feature"
          ? testCasesToGherkin(list, requirements, lang)
          : format === "py"
            ? testCasesToPytest(list, lang)
            : testCasesToMarkdown(list, lang)
    const name = format === "py" ? pytestFileName(projectName) : exportFileName(projectName, format)
    download(text, name, format)
    toast.success(tp("exp.done", list.length))
  }

  const count = cases().length
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={count === 0} data-testid="export-menu">
          <Download /> {t("exp.export")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel className="text-[12px] font-normal text-muted-foreground">
          {selectedCount > 0 ? tp("exp.selected", count) : tp("exp.filtered", count)}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run("csv")} data-testid="export-csv">
          <FileSpreadsheet /> {t("exp.csv")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("feature")} data-testid="export-gherkin">
          <FileCode2 /> {t("exp.gherkin")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("md")} data-testid="export-markdown">
          <FileText /> {t("exp.markdown")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("py")} data-testid="export-pytest">
          <FileTerminal /> {t("exp.pytest")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
