import type { OutputLanguage, TaskName } from "../../_shared/tasks.ts"
import { taskContracts } from "../../_shared/tasks.ts"
import type { z } from "zod"
import type { Part } from "../provider.ts"
import type { ProjectContext } from "../prompt.ts"

export interface BuildContext<T extends TaskName> {
  input: z.output<(typeof taskContracts)[T]["input"]>
  /** Null only for tasks with needsProject = false. */
  project: ProjectContext | null
  outputLanguage: OutputLanguage
  /** Storage paths of images the request may send (already checked against the project). */
  images: string[]
  /** Existing requirement titles, loaded only for tasks with usesRequirements. */
  requirements: string[]
  /** Requirements the input names by id (selectedRequirementIds), loaded through RLS. */
  selected: SelectedRequirement[]
  /** Test cases the input names by id (selectedTestCaseIds), loaded through RLS. */
  testCases: SelectedTestCase[]
  /** The project's test cases, newest first, for tasks with usesTestCaseLibrary. */
  library: LibraryCase[]
}

export interface LibraryCase {
  key: string
  title: string
  type: string
  priority: string
  tags: string[]
  requirementKeys: string[]
}

export interface SelectedTestCase {
  key: string
  title: string
  preconditions: string
  steps: { action: string; data: string; expected: string }[]
}

export interface SelectedRequirement {
  key: string
  title: string
  body: string
}

export interface BuiltPrompt {
  system: string
  parts: Part[]
  /** Storage paths to download and attach as inline images. */
  imagePaths: string[]
}

export interface TaskDefinition<T extends TaskName> {
  name: T
  /** Load the project's requirement titles through RLS before building the prompt. */
  usesRequirements?: boolean
  /** Load the project's test cases (up to LIBRARY_LOAD_LIMIT) through RLS. */
  usesTestCaseLibrary?: boolean
  /** Requirement ids in the input to load; a missing one rejects the request. */
  selectedRequirementIds?: (input: BuildContext<T>["input"]) => string[]
  /** Test case ids in the input to load; a missing one rejects the request. */
  selectedTestCaseIds?: (input: BuildContext<T>["input"]) => string[]
  build: (ctx: BuildContext<T>) => BuiltPrompt
  /**
   * Checks code can make after the schema passed (counts, keys from the input).
   * Returns the output to send, possibly trimmed, or an error message: the
   * answer then counts as invalid and is retried once.
   */
  check?: (
    ctx: BuildContext<T>,
    output: z.output<(typeof taskContracts)[T]["output"]>,
  ) => { ok: true; output: z.output<(typeof taskContracts)[T]["output"]> } | {
    ok: false
    error: string
  }
}
