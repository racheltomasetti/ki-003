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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      canvas_conversations: {
        Row: {
          content: string
          created_at: string
          id: string
          project_id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          project_id: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          project_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "canvas_conversations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_edges: {
        Row: {
          created_at: string
          created_by: string
          edge_id: string
          id: string
          label: string | null
          project_id: string
          source_id: string
          status: string
          style: Json | null
          target_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          edge_id: string
          id?: string
          label?: string | null
          project_id: string
          source_id: string
          status?: string
          style?: Json | null
          target_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          edge_id?: string
          id?: string
          label?: string | null
          project_id?: string
          source_id?: string
          status?: string
          style?: Json | null
          target_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "canvas_edges_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_edges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_nodes: {
        Row: {
          body: string | null
          created_at: string
          created_by: string
          height: number | null
          id: string
          media_paths: string[] | null
          node_id: string
          position_x: number
          position_y: number
          project_id: string
          status: string
          style: Json | null
          title: string | null
          type: string
          updated_at: string
          url: string | null
          url_title: string | null
          user_id: string
          width: number | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string
          height?: number | null
          id?: string
          media_paths?: string[] | null
          node_id: string
          position_x: number
          position_y: number
          project_id: string
          status?: string
          style?: Json | null
          title?: string | null
          type: string
          updated_at?: string
          url?: string | null
          url_title?: string | null
          user_id: string
          width?: number | null
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string
          height?: number | null
          id?: string
          media_paths?: string[] | null
          node_id?: string
          position_x?: number
          position_y?: number
          project_id?: string
          status?: string
          style?: Json | null
          title?: string | null
          type?: string
          updated_at?: string
          url?: string | null
          url_title?: string | null
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "canvas_nodes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_nodes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      capture_pursuits: {
        Row: {
          capture_id: string
          created_at: string
          pursuit_id: string
          user_id: string
        }
        Insert: {
          capture_id: string
          created_at?: string
          pursuit_id: string
          user_id: string
        }
        Update: {
          capture_id?: string
          created_at?: string
          pursuit_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "capture_projects_capture_id_fkey"
            columns: ["capture_id"]
            isOneToOne: false
            referencedRelation: "captures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capture_projects_project_id_fkey"
            columns: ["pursuit_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capture_projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      capture_tags: {
        Row: {
          capture_id: string
          created_at: string
          tag_id: string
          user_id: string
        }
        Insert: {
          capture_id: string
          created_at?: string
          tag_id: string
          user_id: string
        }
        Update: {
          capture_id?: string
          created_at?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "capture_tags_capture_id_fkey"
            columns: ["capture_id"]
            isOneToOne: false
            referencedRelation: "captures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capture_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capture_tags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      captures: {
        Row: {
          body: string | null
          captured_at: string
          chunk_index: number | null
          created_at: string
          enrichment_profile: string
          flow_id: string | null
          fts_body: unknown
          id: string
          is_chunked: boolean
          is_starred: boolean
          media_paths: string[] | null
          parent_id: string | null
          source_metadata: Json | null
          source_title: string | null
          source_type: string
          source_url: string | null
          status: string
          title: string | null
          type: string
          updated_at: string
          user_context: string | null
          user_id: string
          visibility: string
        }
        Insert: {
          body?: string | null
          captured_at?: string
          chunk_index?: number | null
          created_at?: string
          enrichment_profile: string
          flow_id?: string | null
          fts_body?: unknown
          id?: string
          is_chunked?: boolean
          is_starred?: boolean
          media_paths?: string[] | null
          parent_id?: string | null
          source_metadata?: Json | null
          source_title?: string | null
          source_type: string
          source_url?: string | null
          status?: string
          title?: string | null
          type: string
          updated_at?: string
          user_context?: string | null
          user_id: string
          visibility?: string
        }
        Update: {
          body?: string | null
          captured_at?: string
          chunk_index?: number | null
          created_at?: string
          enrichment_profile?: string
          flow_id?: string | null
          fts_body?: unknown
          id?: string
          is_chunked?: boolean
          is_starred?: boolean
          media_paths?: string[] | null
          parent_id?: string | null
          source_metadata?: Json | null
          source_title?: string | null
          source_type?: string
          source_url?: string | null
          status?: string
          title?: string | null
          type?: string
          updated_at?: string
          user_context?: string | null
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "captures_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "captures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logs: {
        Row: {
          body_signals: string[] | null
          created_at: string
          emotions: string[] | null
          energy_level: number | null
          id: string
          log_date: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body_signals?: string[] | null
          created_at?: string
          emotions?: string[] | null
          energy_level?: number | null
          id?: string
          log_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body_signals?: string[] | null
          created_at?: string
          emotions?: string[] | null
          energy_level?: number | null
          id?: string
          log_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrichments: {
        Row: {
          capture_id: string
          capture_intent: string | null
          cycle_day: number | null
          cycle_start_date: string | null
          embedding: string | null
          energy_level: string | null
          enrichment_status: string
          entities: Json | null
          id: string
          key_quotes: string[] | null
          model_used: string | null
          mood_tags: string[] | null
          people_mentioned: string[] | null
          processed_at: string | null
          pursuit_connections: Json | null
          questions_raised: string[] | null
          sentiment: string | null
          source_sentiment: string | null
          summary: string | null
          themes: string[] | null
          time_of_day_cat: string | null
          updated_at: string
          user_context: string | null
        }
        Insert: {
          capture_id: string
          capture_intent?: string | null
          cycle_day?: number | null
          cycle_start_date?: string | null
          embedding?: string | null
          energy_level?: string | null
          enrichment_status?: string
          entities?: Json | null
          id?: string
          key_quotes?: string[] | null
          model_used?: string | null
          mood_tags?: string[] | null
          people_mentioned?: string[] | null
          processed_at?: string | null
          pursuit_connections?: Json | null
          questions_raised?: string[] | null
          sentiment?: string | null
          source_sentiment?: string | null
          summary?: string | null
          themes?: string[] | null
          time_of_day_cat?: string | null
          updated_at?: string
          user_context?: string | null
        }
        Update: {
          capture_id?: string
          capture_intent?: string | null
          cycle_day?: number | null
          cycle_start_date?: string | null
          embedding?: string | null
          energy_level?: string | null
          enrichment_status?: string
          entities?: Json | null
          id?: string
          key_quotes?: string[] | null
          model_used?: string | null
          mood_tags?: string[] | null
          people_mentioned?: string[] | null
          processed_at?: string | null
          pursuit_connections?: Json | null
          questions_raised?: string[] | null
          sentiment?: string | null
          source_sentiment?: string | null
          summary?: string | null
          themes?: string[] | null
          time_of_day_cat?: string | null
          updated_at?: string
          user_context?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enrichments_capture_id_fkey"
            columns: ["capture_id"]
            isOneToOne: true
            referencedRelation: "captures"
            referencedColumns: ["id"]
          },
        ]
      }
      flows: {
        Row: {
          created_at: string
          cycle_day: number | null
          cycle_start_date: string | null
          debrief: string | null
          ended_at: string | null
          energy_after: number | null
          id: string
          label: string
          started_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          cycle_day?: number | null
          cycle_start_date?: string | null
          debrief?: string | null
          ended_at?: string | null
          energy_after?: number | null
          id?: string
          label: string
          started_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          cycle_day?: number | null
          cycle_start_date?: string | null
          debrief?: string | null
          ended_at?: string | null
          energy_after?: number | null
          id?: string
          label?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      period_logs: {
        Row: {
          created_at: string
          date: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_period_started_on: string | null
          avatar_url: string | null
          average_cycle_length: number | null
          average_period_length: number | null
          bio: string | null
          created_at: string
          cycle_type: string | null
          display_name: string | null
          id: string
          memory_document: string | null
          memory_updated_at: string | null
          timezone: string | null
          updated_at: string
        }
        Insert: {
          active_period_started_on?: string | null
          avatar_url?: string | null
          average_cycle_length?: number | null
          average_period_length?: number | null
          bio?: string | null
          created_at?: string
          cycle_type?: string | null
          display_name?: string | null
          id: string
          memory_document?: string | null
          memory_updated_at?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          active_period_started_on?: string | null
          avatar_url?: string | null
          average_cycle_length?: number | null
          average_period_length?: number | null
          bio?: string | null
          created_at?: string
          cycle_type?: string | null
          display_name?: string | null
          id?: string
          memory_document?: string | null
          memory_updated_at?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pursuit_artifacts: {
        Row: {
          content: string
          created_at: string
          id: string
          pursuit_id: string
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          pursuit_id: string
          title: string
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          pursuit_id?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_artifacts_project_id_fkey"
            columns: ["pursuit_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_artifacts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pursuit_conversations: {
        Row: {
          content: string
          created_at: string
          id: string
          pursuit_id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          pursuit_id: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          pursuit_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_conversations_project_id_fkey"
            columns: ["pursuit_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pursuits: {
        Row: {
          color: string | null
          core_question: string | null
          core_question_embedding: string | null
          created_at: string
          description: string | null
          id: string
          link_title: string | null
          link_url: string | null
          name: string
          open_question: string | null
          pursuit_mode: string | null
          sort_order: number
          status: string
          success_looks_like: string | null
          updated_at: string
          user_id: string
          what: string | null
          why: string | null
        }
        Insert: {
          color?: string | null
          core_question?: string | null
          core_question_embedding?: string | null
          created_at?: string
          description?: string | null
          id?: string
          link_title?: string | null
          link_url?: string | null
          name: string
          open_question?: string | null
          pursuit_mode?: string | null
          sort_order?: number
          status?: string
          success_looks_like?: string | null
          updated_at?: string
          user_id: string
          what?: string | null
          why?: string | null
        }
        Update: {
          color?: string | null
          core_question?: string | null
          core_question_embedding?: string | null
          created_at?: string
          description?: string | null
          id?: string
          link_title?: string | null
          link_url?: string | null
          name?: string
          open_question?: string | null
          pursuit_mode?: string | null
          sort_order?: number
          status?: string
          success_looks_like?: string | null
          updated_at?: string
          user_id?: string
          what?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          id: string
          name: string
          user_id: string
        }
        Insert: {
          id?: string
          name: string
          user_id: string
        }
        Update: {
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      todos: {
        Row: {
          created_at: string
          due_date: string | null
          id: string
          notes: string | null
          priority: string
          pursuit_id: string | null
          source: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          priority?: string
          pursuit_id?: string | null
          source?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          priority?: string
          pursuit_id?: string | null
          source?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todos_pursuit_id_fkey"
            columns: ["pursuit_id"]
            isOneToOne: false
            referencedRelation: "pursuits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      compute_cycle_day: {
        Args: { p_captured_at: string; p_user_id: string }
        Returns: {
          cycle_day: number
          cycle_start_date: string
        }[]
      }
      match_captures: {
        Args: {
          match_count?: number
          match_user_id: string
          query_embedding: string
        }
        Returns: {
          body: string
          captured_at: string
          cycle_day: number
          cycle_start_date: string
          id: string
          is_starred: boolean
          similarity: number
          title: string
          type: string
        }[]
      }
      match_pursuit_captures: {
        Args: {
          match_count?: number
          match_pursuit_id: string
          match_user_id: string
          query_embedding: string
        }
        Returns: {
          body: string
          captured_at: string
          cycle_day: number
          id: string
          is_starred: boolean
          questions_raised: string[]
          similarity: number
          summary: string
          themes: string[]
          title: string
        }[]
      }
      restamp_cycle_for_user: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      update_cycle_averages_for_user: {
        Args: { p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
