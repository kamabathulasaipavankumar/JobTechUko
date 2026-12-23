export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_usage: {
        Row: {
          counts_toward_global: boolean
          created_at: string
          dropped_suggestions: number | null
          error: string | null
          feature: Database["public"]["Enums"]["ai_feature"]
          id: string
          input_tokens: number | null
          latency_ms: number | null
          model: string | null
          output_tokens: number | null
          period_day: string
          period_month: string
          provider: string | null
          resource_id: string | null
          review_closed: boolean
          settled_at: string | null
          source: string
          status: Database["public"]["Enums"]["ai_usage_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counts_toward_global?: boolean
          created_at?: string
          dropped_suggestions?: number | null
          error?: string | null
          feature: Database["public"]["Enums"]["ai_feature"]
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string | null
          output_tokens?: number | null
          period_day: string
          period_month: string
          provider?: string | null
          resource_id?: string | null
          review_closed?: boolean
          settled_at?: string | null
          source: string
          status?: Database["public"]["Enums"]["ai_usage_status"]
          user_id: string
        }
        Update: {
          counts_toward_global?: boolean
          created_at?: string
          dropped_suggestions?: number | null
          error?: string | null
          feature?: Database["public"]["Enums"]["ai_feature"]
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string | null
          output_tokens?: number | null
          period_day?: string
          period_month?: string
          provider?: string | null
          resource_id?: string | null
          review_closed?: boolean
          settled_at?: string | null
          source?: string
          status?: Database["public"]["Enums"]["ai_usage_status"]
          user_id?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          created_at: string
          id: string
          message: string
          page_path: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          page_path?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          page_path?: string | null
          user_id?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          analysis: Json | null
          company: string | null
          created_at: string
          description: string
          description_hash: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          company?: string | null
          created_at?: string
          description: string
          description_hash: string
          id?: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          analysis?: Json | null
          company?: string | null
          created_at?: string
          description?: string
          description_hash?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          active: boolean
          counts_toward_global: boolean
          created_at: string
          daily_ai_calls: number
          daily_chat_messages: number
          hourly_job_matches: number
          id: string
          monthly_analyses: number
          monthly_cover_letters: number
          monthly_imports: number
          monthly_tailorings: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          counts_toward_global?: boolean
          created_at?: string
          daily_ai_calls: number
          daily_chat_messages: number
          hourly_job_matches?: number
          id: string
          monthly_analyses: number
          monthly_cover_letters: number
          monthly_imports: number
          monthly_tailorings: number
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          counts_toward_global?: boolean
          created_at?: string
          daily_ai_calls?: number
          daily_chat_messages?: number
          hourly_job_matches?: number
          id?: string
          monthly_analyses?: number
          monthly_cover_letters?: number
          monthly_imports?: number
          monthly_tailorings?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          college: string | null
          consent_version: string | null
          consented_at: string | null
          created_at: string
          credits: number
          full_name: string | null
          getting_started_dismissed_at: string | null
          graduation_year: number | null
          id: string
          plan_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          college?: string | null
          consent_version?: string | null
          consented_at?: string | null
          created_at?: string
          credits?: number
          full_name?: string | null
          getting_started_dismissed_at?: string | null
          graduation_year?: number | null
          id: string
          plan_id?: string
          updated_at?: string
        }
        Update: {
          college?: string | null
          consent_version?: string | null
          consented_at?: string | null
          created_at?: string
          credits?: number
          full_name?: string | null
          getting_started_dismissed_at?: string | null
          graduation_year?: number | null
          id?: string
          plan_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      resumes: {
        Row: {
          analysis: Json | null
          analysis_hash: string | null
          analyzed_at: string | null
          application_email: Json | null
          ats_score: number | null
          base_resume_id: string | null
          card: Json | null
          content_hash: string | null
          cover_letter: Json | null
          created_at: string
          data: NonNullable<Json>
          id: string
          job_id: string | null
          page_breaks: Json | null
          tailoring: Json | null
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          analysis_hash?: string | null
          analyzed_at?: string | null
          application_email?: Json | null
          ats_score?: number | null
          base_resume_id?: string | null
          card?: Json | null
          content_hash?: string | null
          cover_letter?: Json | null
          created_at?: string
          data: NonNullable<Json>
          id?: string
          job_id?: string | null
          page_breaks?: Json | null
          tailoring?: Json | null
          template_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis?: Json | null
          analysis_hash?: string | null
          analyzed_at?: string | null
          application_email?: Json | null
          ats_score?: number | null
          base_resume_id?: string | null
          card?: Json | null
          content_hash?: string | null
          cover_letter?: Json | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          job_id?: string | null
          page_breaks?: Json | null
          tailoring?: Json | null
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resumes_base_resume_id_fkey"
            columns: ["base_resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resumes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_job_events: {
        Row: {
          changed_at: string
          revision: number
          status: string
          tracked_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          revision: number
          status: string
          tracked_id: string
        }
        Update: {
          changed_at?: string
          revision?: number
          status?: string
          tracked_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracked_job_events_tracked_id_fkey"
            columns: ["tracked_id"]
            isOneToOne: false
            referencedRelation: "tracked_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_jobs: {
        Row: {
          applied_on: string | null
          company: string
          copy_id: string | null
          created_at: string
          description: string | null
          follow_up_on: string | null
          id: string
          location: string | null
          notes: string | null
          revision: number
          role: string
          source: string
          status: string
          updated_at: string
          url: string | null
          user_id: string
          work_mode: string | null
        }
        ComputedFields: never
        Insert: {
          applied_on?: string | null
          company: string
          copy_id?: string | null
          created_at?: string
          description?: string | null
          follow_up_on?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          revision?: number
          role: string
          source?: string
          status?: string
          updated_at?: string
          url?: string | null
          user_id?: string
          work_mode?: string | null
        }
        Update: {
          applied_on?: string | null
          company?: string
          copy_id?: string | null
          created_at?: string
          description?: string | null
          follow_up_on?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          revision?: number
          role?: string
          source?: string
          status?: string
          updated_at?: string
          url?: string | null
          user_id?: string
          work_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tracked_jobs_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: true
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_usage: {
        Args: {
          p_dropped_suggestions?: number
          p_id: string
          p_input_tokens: number
          p_latency_ms: number
          p_model: string
          p_output_tokens: number
          p_provider: string
        }
        Returns: boolean
      }
      get_my_usage: { Args: { p_now?: string }; Returns: Json }
      ist_day: { Args: { ts: string }; Returns: string }
      ist_month_start: { Args: { ts: string }; Returns: string }
      record_consent: { Args: { p_version: string }; Returns: undefined }
      refund_usage: {
        Args: { p_error: string; p_id: string }
        Returns: boolean
      }
      reserve_usage: {
        Args: {
          p_counts_toward_global?: boolean
          p_feature: Database["public"]["Enums"]["ai_feature"]
          p_global_daily_cap: number
          p_now?: string
          p_resource?: string
          p_user: string
        }
        Returns: Json
      }
      settle_review_save: {
        Args: {
          p_feature: Database["public"]["Enums"]["ai_feature"]
          p_id: string
          p_saved: boolean
          p_user: string
        }
        Returns: boolean
      }
    }
    Enums: {
      ai_feature:
        | "tailoring"
        | "analysis"
        | "cover_letter"
        | "import"
        | "chat"
        | "health_check"
        | "job_match"
      ai_usage_status: "pending" | "succeeded" | "failed" | "refunded"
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_feature: [
        "tailoring",
        "analysis",
        "cover_letter",
        "import",
        "chat",
        "health_check",
        "job_match",
      ],
      ai_usage_status: ["pending", "succeeded", "failed", "refunded"],
    },
  },
} as const
