import { Info } from "lucide-react"
import { useState } from "react"
import { Navigate, useLocation, useNavigate } from "react-router"
import { useSession } from "@/app/providers/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function LoginPage() {
  const { session, signIn } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState("kamil@example.com")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)

  if (session) return <Navigate to="/" replace />

  const from = (location.state as { from?: string } | null)?.from ?? "/"

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.includes("@")) {
      setError("Enter a valid email address.")
      return
    }
    signIn(email)
    navigate(from, { replace: true })
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-sidebar px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="text-lg font-semibold tracking-tight">QA Workbench</span>
        </div>
        <form
          onSubmit={submit}
          noValidate
          className="grid gap-4 rounded-lg border bg-card p-5 shadow-sm"
          aria-labelledby="login-title"
        >
          <div>
            <h1 id="login-title" className="text-base font-semibold">
              Sign in
            </h1>
            <p className="text-[13px] text-muted-foreground">
              Access is limited to invited accounts.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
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
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p id="login-error" role="alert" className="text-[13px] text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" data-testid="sign-in">
            Sign in
          </Button>
        </form>
        <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          Prototype: any email signs in. Real authentication arrives in Stage 1.
        </p>
      </div>
    </div>
  )
}
