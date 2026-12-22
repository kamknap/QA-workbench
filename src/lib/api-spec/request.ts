import type { ApiTestCase } from "@shared/tasks.ts"

/** The case's path with {params} filled; {{placeholders}} stay, other values are encoded. */
export function concretePath(c: Pick<ApiTestCase, "path" | "pathParams">): string {
  const values = new Map(c.pathParams.map((p) => [p.name, p.value]))
  return c.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = values.get(name)
    if (v === undefined) return `{{${name.replace(/\W/g, "_")}}}`
    return /^\{\{\w+\}\}$/.test(v) ? v : encodeURIComponent(v)
  })
}
