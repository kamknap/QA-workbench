import { AlertTriangle } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { LanguageToggle } from "@/components/LanguageToggle"
import { useState } from "react"
import { Navigate, useLocation } from "react-router"
import { useSession } from "@/app/providers/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { supabaseConfigError } from "@/lib/supabase"

export function LoginPage() {
  const { session, isLoading, signIn } = useSession()
  const location = useLocation()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<"invalid" | "failed" | null>(null)
  const [pending, setPending] = useState(false)
  const { t } = useI18n()

  const from = (location.state as { from?: string } | null)?.from ?? "/"

  if (isLoading) return null
  // A successful sign-in sets the session, which lands here and returns to `from`.
  if (session) return <Navigate to={from} replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.includes("@")) {
      setError("invalid")
      return
    }
    setPending(true)
    const { ok } = await signIn(email.trim(), password)
    setPending(false)
    if (!ok) setError("failed")
  }

  return (
    <div className="relative grid min-h-dvh place-items-center bg-sidebar px-4">
      <div className="absolute top-3 right-3">
        <LanguageToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="text-xl font-semibold tracking-tight">QA Workbench</span>
        </div>
        <form
          onSubmit={submit}
          noValidate
          className="grid gap-4 rounded-[20px] bg-raised p-7 shadow-lift"
          aria-labelledby="login-title"
        >
          <div>
            <h1 id="login-title" className="text-2xl font-semibold tracking-tight">
              {t("login.title")}
            </h1>
            <p className="text-sm text-muted-foreground">{t("login.subtitle")}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="email">{t("login.email")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? "login-error" : undefined}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="password">{t("login.password")}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p id="login-error" role="alert" className="text-sm text-destructive">
              {error === "invalid" ? t("login.invalidEmail") : t("login.failed")}
            </p>
          )}
          <Button
            type="submit"
            className="w-full"
            disabled={pending || !!supabaseConfigError}
            data-testid="sign-in"
          >
            {pending ? t("login.signingIn") : t("login.submit")}
          </Button>
        </form>
        {supabaseConfigError && (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 text-xs text-destructive"
            data-testid="config-error"
          >
            <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
            {t("login.configError")}
          </p>
        )}
      </div>
    </div>
  )
}
