import { checkRows, type FieldDef } from "../../_shared/testdata.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

/** One line per field with its rules, for the prompt. */
export function fieldLine(f: FieldDef, i: number): string {
  const rules = [
    f.type,
    f.required ? "required" : "optional (may be empty)",
    f.minLength !== undefined && `min length ${f.minLength}`,
    f.maxLength !== undefined && `max length ${f.maxLength}`,
    f.min !== undefined && `min ${f.min}`,
    f.max !== undefined && `max ${f.max}`,
    f.minDate && `not before ${f.minDate}`,
    f.maxDate && `not after ${f.maxDate}`,
    f.pattern && `must fully match the regular expression ${f.pattern}`,
    f.values && `one of: ${f.values.join(", ")}`,
    f.unique && "unique across rows",
  ].filter(Boolean)
  return `${i + 1}. ${f.name}: ${rules.join("; ")}`
}

/**
 * testdata.generate (SPEC 5.9): realistic valid rows only. Boundary and invalid
 * sets are computed in code; every row the model writes is checked against the
 * rules here, and rows that break one are dropped.
 */
export const testdataGenerate: TaskDefinition<"testdata.generate"> = {
  name: "testdata.generate",
  build: ({ input, project, outputLanguage }) => ({
    system: [
      "You generate synthetic, realistic test data rows for a QA engineer.",
      `Write exactly ${input.count} rows. Each row is an array with one value per field, in the field order given, every value as text.`,
      "Every value must meet all rules of its field. Formats:",
      "- integer: digits with an optional leading minus; decimal: digits with a dot, such as 12.50.",
      "- date: YYYY-MM-DD; boolean: true or false; enum: exactly one of the listed values.",
      "- email: only reserved domains such as example.com, example.org or name.test.",
      "- phone: digits, spaces, dashes or brackets, optionally starting with +.",
      "- An optional field may be an empty string now and then; a required one never.",
      "Vary the values the way real data varies (lengths, letters with diacritics, typical and less typical cases), while staying valid.",
      "Synthetic data only: never real people, companies, addresses, card numbers or personal ids that could identify someone.",
      `For names, addresses and free text, follow the purpose; when it says nothing, use names and text typical for ${
        outputLanguage === "pl" ? "Poland" : "English-speaking countries"
      }.`,
      "notes: up to 5 short remarks on assumptions you made.",
      commonRules(outputLanguage),
      "Exception: the values follow the field rules and the purpose, not the language rule.",
    ].join("\n"),
    parts: [
      { text: `Project context:\n${projectContextBlock(project!)}` },
      {
        text: [
          input.purpose && inputBlock("purpose", input.purpose),
          inputBlock("fields", input.fields.map(fieldLine).join("\n")),
          inputBlock("fields_json", JSON.stringify({ fields: input.fields, count: input.count })),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    imagePaths: [],
  }),
  check: ({ input }, output) => {
    const { valid, dropped } = checkRows(input.fields, output.rows)
    const needed = Math.ceil(input.count * 0.8)
    if (valid.length < needed) {
      const first = dropped[0]
      return {
        ok: false,
        error: `${dropped.length} of ${output.rows.length} rows break the rules${
          first
            ? ` (row ${first.row + 1}${first.field ? `, ${first.field}` : ""}: ${first.rule})`
            : ""
        }`,
      }
    }
    return { ok: true, output: { ...output, rows: valid.slice(0, input.count) } }
  },
}
