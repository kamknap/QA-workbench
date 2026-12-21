import { Plus, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface Props<K extends string, V extends string> {
  id: string
  items: Array<Record<K | V, string>>
  keyField: K
  valueField: V
  keyLabel: string
  valueLabel: string
  addLabel: string
  onChange: (items: Array<Record<K | V, string>>) => void
}

/** Editable list of two-field rows (glossary, roles, environments). */
export function PairListEditor<K extends string, V extends string>({
  id,
  items,
  keyField,
  valueField,
  keyLabel,
  valueLabel,
  addLabel,
  onChange,
}: Props<K, V>) {
  const { t } = useI18n()
  const update = (i: number, field: K | V, value: string) =>
    onChange(items.map((it, j) => (j === i ? { ...it, [field]: value } : it)))

  return (
    <div className="grid gap-2" data-testid={`${id}-editor`}>
      {items.length > 0 && (
        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,5fr)_2rem] gap-2 px-0.5 text-[13px] font-medium text-muted-foreground sm:grid">
          <span>{keyLabel}</span>
          <span>{valueLabel}</span>
        </div>
      )}
      <ul className="grid gap-2">
        {items.map((it, i) => (
          <li
            key={i}
            className="grid grid-cols-[minmax(0,1fr)_2rem] gap-2 rounded-xl bg-secondary p-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)_2rem] sm:bg-transparent sm:p-0"
            data-testid={`${id}-row`}
          >
            <Input
              aria-label={`${keyLabel} ${i + 1}`}
              value={it[keyField]}
              onChange={(e) => update(i, keyField, e.target.value)}
              className="font-medium"
            />
            <Input
              aria-label={`${valueLabel} ${i + 1}`}
              value={it[valueField]}
              onChange={(e) => update(i, valueField, e.target.value)}
              className="col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto"
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("pair.remove", {
                label: keyLabel.toLowerCase(),
                name: it[keyField] || i + 1,
              })}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="row-span-2 self-center text-muted-foreground hover:text-destructive sm:row-span-1"
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onChange([...items, { [keyField]: "", [valueField]: "" } as Record<K | V, string>])
          }
          data-testid={`${id}-add`}
        >
          <Plus /> {addLabel}
        </Button>
      </div>
    </div>
  )
}
