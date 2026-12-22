export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      api_suites: {
        Row: {
          base_url: string
          case_count: number
          created_at: string
          id: string
          operations: NonNullable<Json>
          output_language: string
          owner_id: string
          project_id: string
          result: NonNullable<Json>
          source_kind: string
          source_text: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string
          case_count: number
          created_at?: string
          id?: string
          operations: NonNullable<Json>
          output_language?: string
          owner_id?: string
          project_id: string
          result: NonNullable<Json>
          source_kind: string
          source_text?: string
          title?: string
          updated_at?: string
        }
        Update: {
          base_url?: string
          case_count?: number
          created_at?: string
          id?: string
          operations?: NonNullable<Json>
          output_language?: string
          owner_id?: string
          project_id?: string
          result?: NonNullable<Json>
          source_kind?: string
          source_text?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_suites_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bug_reports: {
        Row: {
          actual: string
          asset_ids: string[]
          created_at: string
          environment: string
          expected: string
          generated: boolean
          id: string
          key: string
          markdown: string
          notes_for_reporter: NonNullable<Json>
          owner_id: string
          priority: Database["public"]["Enums"]["priority"]
          project_id: string
          raw_notes: string
          severity: Database["public"]["Enums"]["severity"]
          status: Database["public"]["Enums"]["bug_status"]
          status_changed_at: string
          steps: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual?: string
          asset_ids?: string[]
          created_at?: string
          environment?: string
          expected?: string
          generated?: boolean
          id?: string
          key: string
          markdown?: string
          notes_for_reporter?: NonNullable<Json>
          owner_id?: string
          priority?: Database["public"]["Enums"]["priority"]
          project_id: string
          raw_notes?: string
          severity?: Database["public"]["Enums"]["severity"]
          status?: Database["public"]["Enums"]["bug_status"]
          status_changed_at?: string
          steps?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          actual?: string
          asset_ids?: string[]
          created_at?: string
          environment?: string
          expected?: string
          generated?: boolean
          id?: string
          key?: string
          markdown?: string
          notes_for_reporter?: NonNullable<Json>
          owner_id?: string
          priority?: Database["public"]["Enums"]["priority"]
          project_id?: string
          raw_notes?: string
          severity?: Database["public"]["Enums"]["severity"]
          status?: Database["public"]["Enums"]["bug_status"]
          status_changed_at?: string
          steps?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bug_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bug_status_changes: {
        Row: {
          bug_id: string
          created_at: string
          from_status: Database["public"]["Enums"]["bug_status"] | null
          id: string
          owner_id: string
          project_id: string
          to_status: Database["public"]["Enums"]["bug_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bug_id: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["bug_status"] | null
          id?: string
          owner_id?: string
          project_id: string
          to_status: Database["public"]["Enums"]["bug_status"]
          updated_at?: string
        }
        Update: {
          bug_id?: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["bug_status"] | null
          id?: string
          owner_id?: string
          project_id?: string
          to_status?: Database["public"]["Enums"]["bug_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bug_status_changes_bug_id_fkey"
            columns: ["bug_id"]
            isOneToOne: false
            referencedRelation: "bug_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bug_status_changes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      debug_sessions: {
        Row: {
          category: string
          created_at: string
          id: string
          input: NonNullable<Json>
          output_language: string
          owner_id: string
          platform: Database["public"]["Enums"]["platform"]
          project_id: string
          result: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          input: NonNullable<Json>
          output_language?: string
          owner_id?: string
          platform: Database["public"]["Enums"]["platform"]
          project_id: string
          result: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          input?: NonNullable<Json>
          output_language?: string
          owner_id?: string
          platform?: Database["public"]["Enums"]["platform"]
          project_id?: string
          result?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "debug_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_code: {
        Row: {
          created_at: string
          files: NonNullable<Json>
          framework: string
          id: string
          output_language: string
          owner_id: string
          platform: Database["public"]["Enums"]["platform"]
          project_id: string
          result: NonNullable<Json>
          scenario_text: string
          structure_text: string
          target: string
          test_case_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          files: NonNullable<Json>
          framework: string
          id?: string
          output_language?: string
          owner_id?: string
          platform: Database["public"]["Enums"]["platform"]
          project_id: string
          result: NonNullable<Json>
          scenario_text?: string
          structure_text?: string
          target: string
          test_case_ids?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          files?: NonNullable<Json>
          framework?: string
          id?: string
          output_language?: string
          owner_id?: string
          platform?: Database["public"]["Enums"]["platform"]
          project_id?: string
          result?: NonNullable<Json>
          scenario_text?: string
          structure_text?: string
          target?: string
          test_case_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_code_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      llm_usage: {
        Row: {
          created_at: string
          duration_ms: number
          id: string
          input_tokens: number
          output_tokens: number
          owner_id: string
          project_id: string | null
          status: Database["public"]["Enums"]["llm_status"]
          task: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number
          id?: string
          input_tokens?: number
          output_tokens?: number
          owner_id?: string
          project_id?: string | null
          status: Database["public"]["Enums"]["llm_status"]
          task: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          id?: string
          input_tokens?: number
          output_tokens?: number
          owner_id?: string
          project_id?: string | null
          status?: Database["public"]["Enums"]["llm_status"]
          task?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "llm_usage_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_assets: {
        Row: {
          caption: string
          created_at: string
          id: string
          owner_id: string
          project_id: string
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          owner_id?: string
          project_id: string
          storage_path: string
          updated_at?: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          owner_id?: string
          project_id?: string
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          description: string
          devices: NonNullable<Json>
          environments: NonNullable<Json>
          glossary: NonNullable<Json>
          id: string
          is_confidential: boolean
          name: string
          owner_id: string
          platform: Database["public"]["Enums"]["platform"]
          roles: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          devices?: NonNullable<Json>
          environments?: NonNullable<Json>
          glossary?: NonNullable<Json>
          id?: string
          is_confidential?: boolean
          name: string
          owner_id?: string
          platform?: Database["public"]["Enums"]["platform"]
          roles?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          devices?: NonNullable<Json>
          environments?: NonNullable<Json>
          glossary?: NonNullable<Json>
          id?: string
          is_confidential?: boolean
          name?: string
          owner_id?: string
          platform?: Database["public"]["Enums"]["platform"]
          roles?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      regression_runs: {
        Row: {
          change_text: string
          created_at: string
          id: string
          output_language: string
          owner_id: string
          project_id: string
          requirement_ids: string[]
          result: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          change_text: string
          created_at?: string
          id?: string
          output_language?: string
          owner_id?: string
          project_id: string
          requirement_ids?: string[]
          result: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          change_text?: string
          created_at?: string
          id?: string
          output_language?: string
          owner_id?: string
          project_id?: string
          requirement_ids?: string[]
          result?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "regression_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_reviews: {
        Row: {
          created_at: string
          id: string
          input_text: string
          output_language: string
          owner_id: string
          project_id: string
          requirement_id: string | null
          result: NonNullable<Json>
          testability_score: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          input_text: string
          output_language?: string
          owner_id?: string
          project_id: string
          requirement_id?: string | null
          result: NonNullable<Json>
          testability_score: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          input_text?: string
          output_language?: string
          owner_id?: string
          project_id?: string
          requirement_id?: string | null
          result?: NonNullable<Json>
          testability_score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_reviews_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_reviews_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "requirements"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_test_links: {
        Row: {
          created_at: string
          owner_id: string
          project_id: string
          requirement_id: string
          test_case_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          owner_id?: string
          project_id: string
          requirement_id: string
          test_case_id: string
        }
        Update: {
          created_at?: string
          owner_id?: string
          project_id?: string
          requirement_id?: string
          test_case_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_test_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_test_links_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_test_links_test_case_id_fkey"
            columns: ["test_case_id"]
            isOneToOne: false
            referencedRelation: "test_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      requirements: {
        Row: {
          body: string
          created_at: string
          id: string
          key: string
          owner_id: string
          project_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          key: string
          owner_id?: string
          project_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          key?: string
          owner_id?: string
          project_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      test_cases: {
        Row: {
          created_at: string
          generated: boolean
          id: string
          key: string
          owner_id: string
          preconditions: string
          priority: Database["public"]["Enums"]["priority"]
          project_id: string
          rationale: string
          status: Database["public"]["Enums"]["test_status"]
          steps: NonNullable<Json>
          tags: string[]
          technique: Database["public"]["Enums"]["test_technique"]
          title: string
          type: Database["public"]["Enums"]["test_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated?: boolean
          id?: string
          key: string
          owner_id?: string
          preconditions?: string
          priority?: Database["public"]["Enums"]["priority"]
          project_id: string
          rationale?: string
          status?: Database["public"]["Enums"]["test_status"]
          steps?: NonNullable<Json>
          tags?: string[]
          technique?: Database["public"]["Enums"]["test_technique"]
          title: string
          type?: Database["public"]["Enums"]["test_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          generated?: boolean
          id?: string
          key?: string
          owner_id?: string
          preconditions?: string
          priority?: Database["public"]["Enums"]["priority"]
          project_id?: string
          rationale?: string
          status?: Database["public"]["Enums"]["test_status"]
          steps?: NonNullable<Json>
          tags?: string[]
          technique?: Database["public"]["Enums"]["test_technique"]
          title?: string
          type?: Database["public"]["Enums"]["test_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_cases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      test_data_sets: {
        Row: {
          ai_used: boolean
          boundary_rows: NonNullable<Json>
          created_at: string
          fields: NonNullable<Json>
          id: string
          invalid_rows: NonNullable<Json>
          notes: NonNullable<Json>
          output_language: string
          owner_id: string
          project_id: string
          purpose: string
          updated_at: string
          valid_rows: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          ai_used: boolean
          boundary_rows: NonNullable<Json>
          created_at?: string
          fields: NonNullable<Json>
          id?: string
          invalid_rows: NonNullable<Json>
          notes?: NonNullable<Json>
          output_language?: string
          owner_id?: string
          project_id: string
          purpose?: string
          updated_at?: string
          valid_rows: NonNullable<Json>
        }
        Update: {
          ai_used?: boolean
          boundary_rows?: NonNullable<Json>
          created_at?: string
          fields?: NonNullable<Json>
          id?: string
          invalid_rows?: NonNullable<Json>
          notes?: NonNullable<Json>
          output_language?: string
          owner_id?: string
          project_id?: string
          purpose?: string
          updated_at?: string
          valid_rows?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "test_data_sets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      bug_status: "new" | "in_progress" | "ready_for_retest" | "closed" | "reopened" | "rejected"
      llm_status: "ok" | "error" | "rate_limited"
      platform: "web" | "desktop" | "mobile"
      priority: "highest" | "high" | "medium" | "low" | "lowest"
      severity: "critical" | "major" | "minor" | "trivial"
      test_status: "draft" | "approved"
      test_technique:
        | "equivalence_partitioning"
        | "boundary_value_analysis"
        | "decision_table"
        | "state_transition"
        | "error_guessing"
        | "other"
      test_type: "positive" | "negative" | "boundary"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      bug_status: ["new", "in_progress", "ready_for_retest", "closed", "reopened", "rejected"],
      llm_status: ["ok", "error", "rate_limited"],
      platform: ["web", "desktop", "mobile"],
      priority: ["highest", "high", "medium", "low", "lowest"],
      severity: ["critical", "major", "minor", "trivial"],
      test_status: ["draft", "approved"],
      test_technique: [
        "equivalence_partitioning",
        "boundary_value_analysis",
        "decision_table",
        "state_transition",
        "error_guessing",
        "other",
      ],
      test_type: ["positive", "negative", "boundary"],
    },
  },
} as const
