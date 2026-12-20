import { CheckCircle2, FlaskConical, Loader2, LogOut, PlugZap, XCircle } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { useOutputLanguage } from "@/app/providers/language"
import { useSession } from "@/app/providers/session"
import { useTheme, type Theme } from "@/app/providers/theme"
import { PageHeader, Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { api } from "@/lib/mock-api"
import { useUsage } from "@/lib/queries"
import { cn } from "@/lib/utils"

type Conn =
  | { status: "idle" | "testing" }
  | { status: "ok"; latencyMs: number }
  | { status: "error"; message: string }

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" })

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">
          {used}
          <span className="text-muted-foreground">/{limit}</span>
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
      >
        <div
          className={cn("h-full rounded-full bg-primary", pct > 80 && "bg-warn")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export function SettingsPage() {
  const { session, signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const { lang, setLang } = useOutputLanguage()
  const { data: usage } = useUsage()
  const [conn, setConn] = useState<Conn>({ status: "idle" })
  const navigate = useNavigate()

  const test = async () => {
    setConn({ status: "testing" })
    const r = await api.testConnection()
    setConn(
      r.ok ? { status: "ok", latencyMs: r.latencyMs } : { status: "error", message: "No response" },
    )
  }

  const calls = usage?.calls ?? []
  const tokens = calls.reduce((s, c) => s + c.inputTokens + c.outputTokens, 0)

  return (
    <div className="grid max-w-4xl gap-4">
      <PageHeader title="Settings" />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="AI connection">
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2">
              <span className="flex items-center gap-2 text-[13px]">
                <FlaskConical className="size-4 text-warn" aria-hidden />
                Mock mode
              </span>
              <span
                className="rounded-md bg-warn/15 px-1.5 py-px font-mono text-[11px] font-medium text-warn"
                data-testid="mock-mode"
              >
                ON
              </span>
            </div>
            <p className="text-[13px] text-muted-foreground">
              Responses come from fixtures. No Gemini quota is used. The real connection arrives in
              Stage 1.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={test}
                disabled={conn.status === "testing"}
                data-testid="test-connection"
              >
                {conn.status === "testing" ? <Loader2 className="animate-spin" /> : <PlugZap />}
                Test connection
              </Button>
              <span role="status" className="text-[13px]" data-testid="connection-status">
                {conn.status === "ok" && (
                  <span className="flex items-center gap-1.5 text-ok">
                    <CheckCircle2 className="size-4" aria-hidden /> Connected · {conn.latencyMs} ms
                  </span>
                )}
                {conn.status === "error" && (
                  <span className="flex items-center gap-1.5 text-destructive">
                    <XCircle className="size-4" aria-hidden /> {conn.message}
                  </span>
                )}
              </span>
            </div>
          </div>
        </Panel>

        <Panel title="Usage today">
          {usage ? (
            <div className="grid gap-3" data-testid="usage">
              <Meter label="Calls today" used={calls.length} limit={usage.limits.perDay} />
              <Meter label="Calls in the last minute" used={0} limit={usage.limits.perMinute} />
              <p className="text-[12px] text-muted-foreground">
                {tokens.toLocaleString("en-GB")} tokens · local safety limits, separate from
                Gemini's own quota.
              </p>
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">Loading…</p>
          )}
        </Panel>
      </div>

      <Panel title="Recent AI calls">
        <div className="-m-3 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="text-left text-[11px] text-muted-foreground uppercase">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 font-medium">
                  Time
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Task
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Tokens
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Duration
                </th>
              </tr>
            </thead>
            <tbody>
              {[...calls].reverse().map((c, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="px-3 py-1.5 font-mono text-[12px] text-muted-foreground">
                    {time.format(new Date(c.createdAt))}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[12px]">{c.task}</td>
                  <td className="px-3 py-1.5">
                    <span
                      className={cn("text-[12px]", c.status === "ok" ? "text-ok" : "text-warn")}
                    >
                      {c.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-[12px]">
                    {(c.inputTokens + c.outputTokens).toLocaleString("en-GB")}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-[12px]">
                    {(c.durationMs / 1000).toFixed(1)} s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Preferences">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <span id="theme-label" className="text-sm font-medium">
              Theme
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={theme}
              onValueChange={(v) => v && setTheme(v as Theme)}
              aria-labelledby="theme-label"
              className="w-full"
            >
              <ToggleGroupItem value="light" className="flex-1">
                Light
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" className="flex-1">
                Dark
              </ToggleGroupItem>
              <ToggleGroupItem value="system" className="flex-1">
                System
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="grid gap-1.5">
            <span id="lang-label" className="text-sm font-medium">
              AI output language
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={lang}
              onValueChange={(v) => v && setLang(v as "en" | "pl")}
              aria-labelledby="lang-label"
              className="w-full"
            >
              <ToggleGroupItem value="en" className="flex-1">
                English
              </ToggleGroupItem>
              <ToggleGroupItem value="pl" className="flex-1">
                Polski
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      </Panel>

      <Panel title="Account">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px]">
            Signed in as <span className="font-medium">{session?.email}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              signOut()
              navigate("/login")
            }}
            data-testid="settings-sign-out"
          >
            <LogOut /> Sign out
          </Button>
        </div>
      </Panel>
    </div>
  )
}
