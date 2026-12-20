import { createContext, useContext, useState, type ReactNode } from "react"
import { useProjects } from "@/lib/queries"
import type { Project } from "@/lib/schemas"

const KEY = "qaw.activeProjectId"

interface ActiveProjectCtx {
  project: Project | null
  projects: Project[]
  isLoading: boolean
  setActiveProjectId: (id: string) => void
}

const Ctx = createContext<ActiveProjectCtx | null>(null)

export function ActiveProjectProvider({ children }: { children: ReactNode }) {
  const { data: projects = [], isLoading } = useProjects()
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(KEY))
  const project = projects.find((p) => p.id === activeId) ?? projects[0] ?? null

  const setActiveProjectId = (id: string) => {
    localStorage.setItem(KEY, id)
    setActiveId(id)
  }

  return (
    <Ctx.Provider value={{ project, projects, isLoading, setActiveProjectId }}>
      {children}
    </Ctx.Provider>
  )
}

export function useActiveProject() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useActiveProject must be used inside ActiveProjectProvider")
  return v
}
