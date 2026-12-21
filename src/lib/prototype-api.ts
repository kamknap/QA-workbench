/**
 * Prototype (Stage 0) mock of the scenario generator, kept until Stage 2 part B2
 * adds the `scenarios.generate` task. The Scenarios screen is disabled meanwhile.
 */
import { z } from "zod"
import { mockGeneratedScenarios } from "@/mocks/test-cases"
import { testCaseSchema, type TestCase } from "@/lib/schemas"

const GENERATE_MS = 1800

function delay<T>(value: T, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(structuredClone(value)), ms)
    signal?.addEventListener("abort", () => {
      clearTimeout(t)
      reject(new DOMException("Cancelled", "AbortError"))
    })
  })
}

export const api = {
  /** Mock of the `scenarios.generate` LLM task until Stage 2 part B2. */
  generateScenarios: (_input: string, signal?: AbortSignal): Promise<TestCase[]> =>
    delay(z.array(testCaseSchema).parse(mockGeneratedScenarios), GENERATE_MS, signal),
}
