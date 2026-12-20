import type { TaskDefinition } from "./types.ts"

/** Cheapest possible call: proves the key, the model name and structured output work. */
export const systemPing: TaskDefinition<"system.ping"> = {
  name: "system.ping",
  build: () => ({
    system: 'You are a health check. Reply with the JSON object {"ok": true} and nothing else.',
    parts: [{ text: "ping" }],
    imagePaths: [],
  }),
}
