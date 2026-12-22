export { csvField, testCasesToCsv } from "./csv"
export { testCasesToGherkin } from "./gherkin"
export { testCasesToMarkdown } from "./markdown"
import { pyIdent } from "./pytest"
export { pyIdent, testCasesToPytest } from "./pytest"

/** "ShopFlow 2.0" + "csv" on 2026-12-21 → "shopflow-2-0-test-cases-2026-12-21.csv". */
export function exportFileName(projectName: string, ext: string, date = new Date()): string {
  const slug =
    projectName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ł/g, "l")
      .replace(/Ł/g, "L")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  const pad = (n: number) => String(n).padStart(2, "0")
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${slug}-test-cases-${day}.${ext}`
}

/** "ShopFlow 2.0" → "test_shopflow_2_0.py": a name pytest collects. */
export const pytestFileName = (projectName: string) =>
  `test_${pyIdent(projectName, 40) === "case" ? "project" : pyIdent(projectName, 40)}.py`
