import { Download } from "lucide-react"
import { useState } from "react"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  allSetsJson,
  type DataSets,
  type DesignedRow,
  type FieldDef,
  type SetName,
  setToCsv,
  setToJson,
} from "@/lib/testdata"
import { cn } from "@/lib/utils"

function download(text: string, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const SETS: SetName[] = ["valid", "boundary", "invalid"]

/** The three sets in tabs, with JSON and CSV per set (SPEC 5.9). Values render as text. */
export function DataSetView({
  fields,
  sets,
  notes,
  aiUsed,
}: {
  fields: FieldDef[]
  sets: DataSets
  notes: string[]
  aiUsed: boolean
}) {
  const { t, tp } = useI18n()
  const [tab, setTab] = useState<SetName>("valid")
  const count = (s: SetName) => (s === "valid" ? sets.valid.length : sets[s].length)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="td-result">
      <Panel
        surface="raised"
        title={t("td.resultTitle")}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              download(allSetsJson(fields, sets), "application/json", "test-data.json")
            }
            data-testid="td-download-all"
          >
            <Download aria-hidden /> {t("td.downloadAll")}
          </Button>
        }
      >
        <div className="grid gap-3">
          <p className="text-[12px] text-muted-foreground" data-testid="td-source">
            {aiUsed ? t("td.sourceAi") : t("td.sourceCode")}
          </p>
          {notes.length > 0 && (
            <ul
              className="grid list-disc gap-1 pl-5 text-[13px] text-muted-foreground"
              data-testid="td-notes"
            >
              {notes.map((n, i) => (
                <li key={i} className="break-words">
                  {n}
                </li>
              ))}
            </ul>
          )}
          <Tabs value={tab} onValueChange={(v) => setTab(v as SetName)}>
            <TabsList className="w-full">
              {SETS.map((s) => (
                <TabsTrigger key={s} value={s} className="flex-1" data-testid={`td-tab-${s}`}>
                  {t(`td.set.${s}`)} <span className="text-muted-foreground">{count(s)}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            {SETS.map((s) => (
              <TabsContent key={s} value={s} className="grid gap-3 pt-2">
                <p className="text-[12px] text-muted-foreground">{t(`td.setHelp.${s}`)}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton
                    label={t("td.copyJson")}
                    getText={() => setToJson(fields, s, sets)}
                    variant="outline"
                    data-testid="td-copy-json"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      download(
                        setToJson(fields, s, sets),
                        "application/json",
                        `test-data-${s}.json`,
                      )
                    }
                    data-testid="td-download-json"
                  >
                    <Download aria-hidden /> JSON
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      download(
                        setToCsv(fields, s, sets),
                        "text/csv;charset=utf-8",
                        `test-data-${s}.csv`,
                      )
                    }
                    data-testid="td-download-csv"
                  >
                    <Download aria-hidden /> CSV
                  </Button>
                </div>
                {count(s) === 0 ? (
                  <p className="text-sm text-muted-foreground" data-testid="td-set-empty">
                    {t(`td.setEmpty.${s}`)}
                  </p>
                ) : (
                  <DataTable fields={fields} set={s} sets={sets} />
                )}
                <p className="sr-only">{tp("td.rowCount", count(s))}</p>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </Panel>
    </div>
  )
}

function DataTable({ fields, set, sets }: { fields: FieldDef[]; set: SetName; sets: DataSets }) {
  const { t } = useI18n()
  const designed: DesignedRow[] | null = set === "valid" ? null : sets[set]
  const rows = designed ? designed.map((r) => r.values) : sets.valid
  return (
    <div className="max-h-[28rem] overflow-auto rounded-xl ring-1 ring-input">
      <table className="w-full border-collapse text-[12.5px]" data-testid="td-table">
        <thead className="sticky top-0 bg-raised">
          <tr>
            {designed && (
              <th scope="col" className="px-2.5 py-2 text-left font-medium whitespace-nowrap">
                {t("td.case")}
              </th>
            )}
            {fields.map((f) => (
              <th
                key={f.name}
                scope="col"
                className="px-2.5 py-2 text-left font-mono font-medium whitespace-nowrap"
              >
                {f.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const d = designed?.[r]
            return (
              <tr
                key={r}
                className="border-t"
                data-testid="td-row"
                data-valid={d ? String(d.valid) : "true"}
              >
                {d && (
                  <td className="px-2.5 py-1.5 whitespace-nowrap">
                    <span
                      className={cn(
                        "mr-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                        d.valid ? "bg-ok/15 text-ok" : "bg-sev-critical/10 text-sev-critical",
                      )}
                    >
                      {d.valid ? t("td.validBadge") : t("td.invalidBadge")}
                    </span>
                    {d.label}
                  </td>
                )}
                {row.map((v, i) => (
                  <td
                    key={i}
                    className={cn(
                      "max-w-56 truncate px-2.5 py-1.5 font-mono",
                      d && fields[i]!.name === d.field && "font-semibold text-foreground",
                      v === "" && "text-muted-foreground italic",
                    )}
                    title={v}
                  >
                    {v === "" ? t("td.empty") : v}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
