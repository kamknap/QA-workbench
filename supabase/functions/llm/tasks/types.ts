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
}

export interface BuiltPrompt {
  system: string
  parts: Part[]
  /** Storage paths to download and attach as inline images. */
  imagePaths: string[]
}

export interface TaskDefinition<T extends TaskName> {
  name: T
  build: (ctx: BuildContext<T>) => BuiltPrompt
}
