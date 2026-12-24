export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      app_versions: {
        Row: {
          min_version: string | null;
          platform: Database['public']['Enums']['app_platform'];
        };
        ComputedFields: never;
        Insert: {
          min_version?: string | null;
          platform: Database['public']['Enums']['app_platform'];
        };
        Update: {
          min_version?: string | null;
          platform?: Database['public']['Enums']['app_platform'];
        };
        Relationships: [];
      };
      companies: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          company_id: string;
          created_at: string;
          display_name: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          phone_e164: string;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database['public']['Enums']['company_role'];
          status: Database['public']['Enums']['invitation_status'];
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          company_id: string;
          created_at?: string;
          display_name: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          phone_e164: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database['public']['Enums']['company_role'];
          status?: Database['public']['Enums']['invitation_status'];
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          company_id?: string;
          created_at?: string;
          display_name?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          phone_e164?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database['public']['Enums']['company_role'];
          status?: Database['public']['Enums']['invitation_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      material_prices: {
        Row: {
          bag_kg: number | null;
          company_id: string;
          created_at: string;
          created_by: string;
          id: string;
          material_id: string;
          price_before_iva_cents: number;
          purchase_unit: Database['public']['Enums']['purchase_unit'];
          valid_from: string;
        };
        ComputedFields: never;
        Insert: {
          bag_kg?: number | null;
          company_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          material_id: string;
          price_before_iva_cents: number;
          purchase_unit: Database['public']['Enums']['purchase_unit'];
          valid_from: string;
        };
        Update: {
          bag_kg?: number | null;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          material_id?: string;
          price_before_iva_cents?: number;
          purchase_unit?: Database['public']['Enums']['purchase_unit'];
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'material_prices_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'material_prices_company_id_material_id_fkey';
            columns: ['company_id', 'material_id'];
            isOneToOne: false;
            referencedRelation: 'materials';
            referencedColumns: ['company_id', 'id'];
          },
        ];
      };
      materials: {
        Row: {
          company_id: string;
          created_at: string;
          density_kg_per_m3: number | null;
          id: string;
          kind: Database['public']['Enums']['material_kind'];
          name: string;
          quantity_unit: Database['public']['Enums']['quantity_unit'];
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          density_kg_per_m3?: number | null;
          id?: string;
          kind: Database['public']['Enums']['material_kind'];
          name: string;
          quantity_unit: Database['public']['Enums']['quantity_unit'];
        };
        Update: {
          company_id?: string;
          created_at?: string;
          density_kg_per_m3?: number | null;
          id?: string;
          kind?: Database['public']['Enums']['material_kind'];
          name?: string;
          quantity_unit?: Database['public']['Enums']['quantity_unit'];
        };
        Relationships: [
          {
            foreignKeyName: 'materials_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: {
          company_id: string;
          created_at: string;
          display_name: string;
          id: string;
          invitation_id: string;
          phone_e164: string;
          removed_at: string | null;
          removed_by: string | null;
          role: Database['public']['Enums']['company_role'];
          status: Database['public']['Enums']['membership_status'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          display_name: string;
          id?: string;
          invitation_id: string;
          phone_e164: string;
          removed_at?: string | null;
          removed_by?: string | null;
          role: Database['public']['Enums']['company_role'];
          status?: Database['public']['Enums']['membership_status'];
          user_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          invitation_id?: string;
          phone_e164?: string;
          removed_at?: string | null;
          removed_by?: string | null;
          role?: Database['public']['Enums']['company_role'];
          status?: Database['public']['Enums']['membership_status'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'memberships_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_invitation_id_fkey';
            columns: ['invitation_id'];
            isOneToOne: false;
            referencedRelation: 'invitations';
            referencedColumns: ['id'];
          },
        ];
      };
      mix_design_lines: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          material_id: string;
          mix_design_id: string;
          quantity_per_m3: number;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          material_id: string;
          mix_design_id: string;
          quantity_per_m3: number;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          material_id?: string;
          mix_design_id?: string;
          quantity_per_m3?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'mix_design_lines_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'mix_design_lines_company_id_material_id_fkey';
            columns: ['company_id', 'material_id'];
            isOneToOne: false;
            referencedRelation: 'materials';
            referencedColumns: ['company_id', 'id'];
          },
          {
            foreignKeyName: 'mix_design_lines_company_id_mix_design_id_fkey';
            columns: ['company_id', 'mix_design_id'];
            isOneToOne: false;
            referencedRelation: 'mix_designs';
            referencedColumns: ['company_id', 'id'];
          },
        ];
      };
      mix_designs: {
        Row: {
          archived_at: string | null;
          company_id: string;
          created_at: string;
          id: string;
          max_aggregate_size_mm: number;
          name: string;
          revision: number;
          slump_cm: number;
          strength_kg_cm2: number;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          max_aggregate_size_mm: number;
          name: string;
          revision?: number;
          slump_cm: number;
          strength_kg_cm2: number;
        };
        Update: {
          archived_at?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          max_aggregate_size_mm?: number;
          name?: string;
          revision?: number;
          slump_cm?: number;
          strength_kg_cm2?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'mix_designs_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      current_material_prices: {
        Row: {
          bag_kg: number | null;
          company_id: string;
          created_at: string;
          created_by: string;
          id: string;
          material_id: string;
          price_before_iva_cents: number;
          purchase_unit: Database['public']['Enums']['purchase_unit'];
          valid_from: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'material_prices_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'material_prices_company_id_material_id_fkey';
            columns: ['company_id', 'material_id'];
            isOneToOne: false;
            referencedRelation: 'materials';
            referencedColumns: ['company_id', 'id'];
          },
        ];
      };
    };
    Functions: {
      claim_invitation: {
        Args: Record<PropertyKey, never>;
        Returns: {
          company_id: string;
          created_at: string;
          display_name: string;
          id: string;
          invitation_id: string;
          phone_e164: string;
          removed_at: string | null;
          removed_by: string | null;
          role: Database['public']['Enums']['company_role'];
          status: Database['public']['Enums']['membership_status'];
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'memberships';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      mix_design_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: {
          company_id: string;
          id: string;
          max_aggregate_size_mm: string;
          name: string;
          slump_cm: string;
          strength_kg_cm2: string;
        }[];
      };
      save_mix_design: {
        Args: {
          company_id: string;
          expected_revision?: number;
          lines: Json;
          max_aggregate_size_mm: number;
          mix_design_id: string;
          name: string;
          slump_cm: number;
          strength_kg_cm2: number;
        };
        Returns: string;
      };
    };
    Enums: {
      app_platform: 'android' | 'ios';
      company_role: 'owner' | 'seller';
      invitation_status: 'pending' | 'accepted' | 'revoked' | 'expired';
      material_kind:
        'cement' | 'aggregate' | 'water' | 'admixture' | 'fiber' | 'other';
      membership_status: 'active' | 'removed';
      purchase_unit: 'kg' | 't' | 'm3' | 'l' | 'bag';
      quantity_unit: 'kg' | 'l';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_platform: ['android', 'ios'],
      company_role: ['owner', 'seller'],
      invitation_status: ['pending', 'accepted', 'revoked', 'expired'],
      material_kind: [
        'cement',
        'aggregate',
        'water',
        'admixture',
        'fiber',
        'other',
      ],
      membership_status: ['active', 'removed'],
      purchase_unit: ['kg', 't', 'm3', 'l', 'bag'],
      quantity_unit: ['kg', 'l'],
    },
  },
} as const;
