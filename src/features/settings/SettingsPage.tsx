import { CheckCircle2, FlaskConical, Loader2, LogOut, PlugZap, XCircle } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { useI18n, useOutputLanguage, type OutputSetting } from "@/app/providers/language"
import { LanguageToggle } from "@/components/LanguageToggle"
import { useSession } from "@/app/providers/session"
import { useTheme, type Theme } from "@/app/providers/theme"
import { PageHeader, Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { callLlm, LlmError } from "@/lib/llm"
import { qk } from "@/lib/queries"
import { useQueryClient } from "@tanstack/react-query"
import { LLM_LIMITS } from "@shared/limits.ts"
import { useUsage } from "@/lib/queries"
import { MINUTE_MS } from "@shared/limits.ts"
import { cn } from "@/lib/utils"

type Conn =
  | { status: "idle" | "testing" }
  | { status: "ok"; latencyMs: number; model: string; mock: boolean }
  | { status: "error"; code: string; message: string }

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">
          {used}
          <span className="text-muted-foreground">/{limit}</span>
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-secondary"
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
  const { t, locale, outputSetting, setOutputSetting } = useI18n()
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" })
  const { data: usage, dataUpdatedAt: usageUpdatedAt, error: usageError } = useUsage()
  const [conn, setConn] = useState<Conn>({ status: "idle" })
  const navigate = useNavigate()

  const qc = useQueryClient()
  const { lang } = useOutputLanguage()

  /** Calls the cheap system.ping task through the real function (SPEC 4.5). */
  const test = async () => {
    setConn({ status: "testing" })
    const started = performance.now()
    try {
      const r = await callLlm("system.ping", null, {}, lang)
      setConn({
        status: "ok",
        latencyMs: Math.round(performance.now() - started),
        model: r.usage.model,
        mock: r.usage.mock,
      })
    } catch (e) {
      setConn({
        status: "error",
        code: e instanceof LlmError ? e.code : "network",
        message: e instanceof Error ? e.message : String(e),
      })
    } finally {
      void qc.invalidateQueries({ queryKey: qk.usage })
    }
  }
  const mock = conn.status === "ok" ? conn.mock : null

  const calls = usage?.calls ?? []
  const now = usage ? usageUpdatedAt : 0
  const tokens = calls.reduce((s, c) => s + c.inputTokens + c.outputTokens, 0)

  return (
    <div className="grid max-w-5xl gap-5">
      <PageHeader title={t("settings.title")} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("settings.ai")}>
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-sm">
                <FlaskConical
                  className={cn("size-4", mock ? "text-warn" : "text-muted-foreground")}
                  aria-hidden
                />
                {t("settings.mockMode")}
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[13px] font-medium",
                  mock ? "bg-warn/15 text-warn" : "bg-muted text-muted-foreground",
                )}
                data-testid="mock-mode"
              >
                {mock === null ? "?" : mock ? t("settings.on") : t("settings.mockOff")}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {mock === null
                ? t("settings.mockUnknown")
                : mock
                  ? t("settings.mockBody")
                  : `${t("settings.model")}: ${conn.status === "ok" ? conn.model : ""}`}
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
                {t("settings.test")}
              </Button>
              <span role="status" className="text-sm" data-testid="connection-status">
                {conn.status === "ok" && (
                  <span className="flex items-center gap-1.5 text-ok">
                    <CheckCircle2 className="size-4" aria-hidden />{" "}
                    {t("settings.connected", { ms: conn.latencyMs, model: conn.model })}
                  </span>
                )}
                {conn.status === "error" && (
                  <span className="flex items-center gap-1.5 text-destructive">
                    <XCircle className="size-4 shrink-0" aria-hidden />
                    {conn.code === "network" ? t("settings.noResponse") : conn.message}
                  </span>
                )}
              </span>
            </div>
          </div>
        </Panel>

        <Panel title={t("settings.usage")}>
          {usage ? (
            <div className="grid gap-3" data-testid="usage">
              <Meter
                label={t("settings.callsToday")}
                used={calls.length}
                limit={usage.limits.perDay}
              />
              <Meter
                label={t("settings.callsMinute")}
                used={calls.filter((c) => Date.parse(c.createdAt) > now - MINUTE_MS).length}
                limit={usage.limits.perMinute}
              />
              <p className="text-[13px] text-muted-foreground">
                {t("settings.tokensNote", { tokens: tokens.toLocaleString(locale) })}{" "}
                {t("settings.limitsNote", { ...LLM_LIMITS })}
              </p>
            </div>
          ) : usageError ? (
            <p role="alert" className="text-sm text-destructive" data-testid="usage-error">
              {t("common.errorWith", { error: usageError.message })}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          )}
        </Panel>
      </div>

      <Panel title={t("settings.recent")}>
        <div className="-mx-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[13px] text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("settings.col.time")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("settings.col.task")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("settings.col.status")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("settings.col.tokens")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("settings.col.duration")}
                </th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="px-3 py-1.5 font-mono text-[13px] text-muted-foreground">
                    {time.format(new Date(c.createdAt))}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[13px]">{c.task}</td>
                  <td className="px-3 py-1.5">
                    <span
                      className={cn("text-[13px]", c.status === "ok" ? "text-ok" : "text-warn")}
                    >
                      {t(`settings.callStatus.${c.status}`)}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-[13px]">
                    {(c.inputTokens + c.outputTokens).toLocaleString(locale)}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-[13px]">
                    {(c.durationMs / 1000).toLocaleString(locale, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}{" "}
                    s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title={t("settings.prefs")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <span id="theme-label" className="text-[13px] font-medium text-muted-foreground">
              {t("settings.theme")}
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
                {t("theme.light")}
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" className="flex-1">
                {t("theme.dark")}
              </ToggleGroupItem>
              <ToggleGroupItem value="system" className="flex-1">
                {t("theme.system")}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[13px] font-medium text-muted-foreground">
              {t("settings.uiLanguage")}
            </span>
            <div>
              <LanguageToggle />
            </div>
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <span id="lang-label" className="text-[13px] font-medium text-muted-foreground">
              {t("settings.outputLanguage")}
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={outputSetting}
              onValueChange={(v) => v && setOutputSetting(v as OutputSetting)}
              aria-labelledby="lang-label"
              aria-describedby="lang-hint"
              className="w-full sm:w-auto"
              data-testid="output-language-setting"
            >
              <ToggleGroupItem value="ui" className="flex-1 px-3">
                {t("settings.outputSame")}
              </ToggleGroupItem>
              <ToggleGroupItem value="en" lang="en" className="flex-1 px-3">
                English
              </ToggleGroupItem>
              <ToggleGroupItem value="pl" lang="pl" className="flex-1 px-3">
                Polski
              </ToggleGroupItem>
            </ToggleGroup>
            <p id="lang-hint" className="text-[13px] text-muted-foreground">
              {t("settings.outputHint")}
            </p>
          </div>
        </div>
      </Panel>

      <Panel title={t("settings.account")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm">
            {t("settings.signedInAs")} <span className="font-medium">{session?.email}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void signOut().then(() => navigate("/login"))
            }}
            data-testid="settings-sign-out"
          >
            <LogOut /> {t("auth.signOut")}
          </Button>
        </div>
      </Panel>
    </div>
  )
}
