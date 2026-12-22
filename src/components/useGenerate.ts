import { useRef, useState } from "react"
import { type LimitInfo, limitOf } from "@/lib/llm"

type State<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; message: string; code?: string; limit?: LimitInfo }

/** Cancellable one-shot generation (LLM task) with explicit states. */
export function useGenerate<A extends unknown[], T>(
  fn: (...args: [...A, AbortSignal]) => Promise<T>,
) {
  const [state, setState] = useState<State<T>>({ status: "idle" })
  const [runs, setRuns] = useState(0)
  const ctrl = useRef<AbortController | null>(null)

  const run = async (...args: A) => {
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setState({ status: "loading" })
    try {
      const data = await fn(...args, c.signal)
      setState({ status: "success", data })
      setRuns((n) => n + 1)
      return data
    } catch (e) {
      if (c.signal.aborted) return
      const code = (e as { code?: unknown }).code
      setState({
        status: "error",
        message: e instanceof Error ? e.message : String(e),
        code: typeof code === "string" ? code : undefined,
        limit: limitOf(e),
      })
    }
  }

  const cancel = () => {
    ctrl.current?.abort()
    setState({ status: "idle" })
  }

  const set = (data: T) => setState({ status: "success", data })
  const reset = () => setState({ status: "idle" })

  return { state, runs, run, cancel, set, reset }
}
