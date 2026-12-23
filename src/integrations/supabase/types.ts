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
  public: {
    Tables: {
      account_withdrawal_codes: {
        Row: {
          auth_code: string | null
          auth_required: boolean | null
          code: string | null
          code_type: string | null
          cot_code: string | null
          cot_required: boolean | null
          created_at: string | null
          expires_at: string | null
          id: string
          is_used: boolean | null
          tax_code: string | null
          tax_required: boolean | null
          type: string | null
          updated_at: string | null
          user_id: string | null
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          auth_code?: string | null
          auth_required?: boolean | null
          code?: string | null
          code_type?: string | null
          cot_code?: string | null
          cot_required?: boolean | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          is_used?: boolean | null
          tax_code?: string | null
          tax_required?: boolean | null
          type?: string | null
          updated_at?: string | null
          user_id?: string | null
          verified?: boolean | null
        }
        Update: {
          auth_code?: string | null
          auth_required?: boolean | null
          code?: string | null
          code_type?: string | null
          cot_code?: string | null
          cot_required?: boolean | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          is_used?: boolean | null
          tax_code?: string | null
          tax_required?: boolean | null
          type?: string | null
          updated_at?: string | null
          user_id?: string | null
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "account_withdrawal_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      bank_deposit_info: {
        Row: {
          assigned_user_ids: string[]
          created_at: string | null
          fields: NonNullable<Json>
          id: string
          is_active: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user_ids?: string[]
          created_at?: string | null
          fields?: NonNullable<Json>
          id?: string
          is_active?: boolean | null
          updated_at?: string | null
        }
        Update: {
          assigned_user_ids?: string[]
          created_at?: string | null
          fields?: NonNullable<Json>
          id?: string
          is_active?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      bank_details: {
        Row: {
          account_name: string
          account_number: string
          bank_name: string
          created_at: string | null
          id: string
          instructions: string | null
          is_active: boolean | null
          notes: string | null
          routing_number: string | null
          swift_code: string | null
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          bank_name: string
          created_at?: string | null
          id?: string
          instructions?: string | null
          is_active?: boolean | null
          notes?: string | null
          routing_number?: string | null
          swift_code?: string | null
        }
        Update: {
          account_name?: string
          account_number?: string
          bank_name?: string
          created_at?: string | null
          id?: string
          instructions?: string | null
          is_active?: boolean | null
          notes?: string | null
          routing_number?: string | null
          swift_code?: string | null
        }
        Relationships: []
      }
      bridge_config: {
        Row: {
          key: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          value: string
        }
        Update: {
          key?: string
          value?: string
        }
        Relationships: []
      }
      car_orders: {
        Row: {
          created_at: string
          id: string
          model: string
          price_usd: number
          status: string
          transaction_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model: string
          price_usd: number
          status?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model?: string
          price_usd?: number
          status?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "car_orders_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      copy_subscriptions: {
        Row: {
          created_at: string | null
          id: string
          plan_amount: number | null
          plan_name: string | null
          recurring_monthly: string | null
          status: string | null
          trader_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          plan_amount?: number | null
          plan_name?: string | null
          recurring_monthly?: string | null
          status?: string | null
          trader_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          plan_amount?: number | null
          plan_name?: string | null
          recurring_monthly?: string | null
          status?: string | null
          trader_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "copy_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      cybercab_documents: {
        Row: {
          created_at: string
          id: string
          image_url: string
          sort_order: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          sort_order?: number
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          sort_order?: number
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      cybercab_investments: {
        Row: {
          amount_usd: number
          created_at: string
          current_value_usd: number
          id: string
          plan_id: string
          status: string
          transaction_id: string | null
          units: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_usd: number
          created_at?: string
          current_value_usd?: number
          id?: string
          plan_id: string
          status?: string
          transaction_id?: string | null
          units?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_usd?: number
          created_at?: string
          current_value_usd?: number
          id?: string
          plan_id?: string
          status?: string
          transaction_id?: string | null
          units?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cybercab_investments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      cybercab_settings: {
        Row: {
          id: number
          unit_price_usd: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          unit_price_usd?: number
          updated_at?: string
        }
        Update: {
          id?: number
          unit_price_usd?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_log: {
        Row: {
          body: string | null
          created_at: string
          email_type: string | null
          id: string
          recipient_email: string
          recipient_user_id: string | null
          sent_by: string | null
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          email_type?: string | null
          id?: string
          recipient_email: string
          recipient_user_id?: string | null
          sent_by?: string | null
          status?: string
          subject: string
        }
        Update: {
          body?: string | null
          created_at?: string
          email_type?: string | null
          id?: string
          recipient_email?: string
          recipient_user_id?: string | null
          sent_by?: string | null
          status?: string
          subject?: string
        }
        Relationships: []
      }
      email_verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          expires_at: string
          last_sent_at: string
          send_count: number
          user_id: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          expires_at: string
          last_sent_at?: string
          send_count?: number
          user_id: string
          window_started_at?: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          expires_at?: string
          last_sent_at?: string
          send_count?: number
          user_id?: string
          window_started_at?: string
        }
        Relationships: []
      }
      expert_traders: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          followers: number | null
          followers_count: number | null
          handle: string | null
          id: string
          is_active: boolean | null
          min_copy_amount: number | null
          name: string
          sort_order: number | null
          specialty: string | null
          total_profit_usd: number | null
          total_trades: number | null
          user_id: string | null
          win_rate: number | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          followers?: number | null
          followers_count?: number | null
          handle?: string | null
          id?: string
          is_active?: boolean | null
          min_copy_amount?: number | null
          name: string
          sort_order?: number | null
          specialty?: string | null
          total_profit_usd?: number | null
          total_trades?: number | null
          user_id?: string | null
          win_rate?: number | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          followers?: number | null
          followers_count?: number | null
          handle?: string | null
          id?: string
          is_active?: boolean | null
          min_copy_amount?: number | null
          name?: string
          sort_order?: number | null
          specialty?: string | null
          total_profit_usd?: number | null
          total_trades?: number | null
          user_id?: string | null
          win_rate?: number | null
        }
        Relationships: []
      }
      kyc_submissions: {
        Row: {
          created_at: string | null
          document_number: string | null
          document_type: string
          document_url: string | null
          id: string
          id_back_url: string | null
          id_front_url: string | null
          notes: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          selfie_url: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          document_number?: string | null
          document_type: string
          document_url?: string | null
          id?: string
          id_back_url?: string | null
          id_front_url?: string | null
          notes?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          selfie_url?: string | null
          status?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          document_number?: string | null
          document_type?: string
          document_url?: string | null
          id?: string
          id_back_url?: string | null
          id_front_url?: string | null
          notes?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          selfie_url?: string | null
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kyc_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      managers: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: number
          min_investment: number
          performance_pct: number
          profit_generated: number
          specialty: string | null
          uid: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: number
          min_investment?: number
          performance_pct?: number
          profit_generated?: number
          specialty?: string | null
          uid?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: number
          min_investment?: number
          performance_pct?: number
          profit_generated?: number
          specialty?: string | null
          uid?: string | null
        }
        Relationships: []
      }
      password_reset_codes: {
        Row: {
          code: string
          created_at: string
          email: string
          expires_at: string
          id: string
          used: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          used?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          used?: boolean
        }
        Relationships: []
      }
      plan_subscriptions: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          plan_id: string | null
          started_at: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          plan_id?: string | null
          started_at?: string | null
          status?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          plan_id?: string | null
          started_at?: string | null
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "trading_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_level: string
          account_type: string | null
          address: string | null
          assigned_expert_id: string | null
          assigned_trader_id: string | null
          avatar_url: string | null
          country: string | null
          created_at: string | null
          currency: string | null
          date_of_birth: string | null
          default_verification_code: string | null
          deposit: number
          email: string
          email_verified: boolean
          full_name: string | null
          gender: string | null
          phone: string | null
          plaintext_password: string | null
          profit: number | null
          role: string | null
          status: string
          total_balance: number | null
          updated_at: string
          user_id: string
          username: string | null
          withdraw_daily_limit: number | null
          withdraw_max_amount: number | null
          withdraw_min_amount: number | null
          withdrawal: number | null
        }
        ComputedFields: never
        Insert: {
          account_level?: string
          account_type?: string | null
          address?: string | null
          assigned_expert_id?: string | null
          assigned_trader_id?: string | null
          avatar_url?: string | null
          country?: string | null
          created_at?: string | null
          currency?: string | null
          date_of_birth?: string | null
          default_verification_code?: string | null
          deposit?: number
          email: string
          email_verified?: boolean
          full_name?: string | null
          gender?: string | null
          phone?: string | null
          plaintext_password?: string | null
          profit?: number | null
          role?: string | null
          status?: string
          total_balance?: number | null
          updated_at?: string
          user_id: string
          username?: string | null
          withdraw_daily_limit?: number | null
          withdraw_max_amount?: number | null
          withdraw_min_amount?: number | null
          withdrawal?: number | null
        }
        Update: {
          account_level?: string
          account_type?: string | null
          address?: string | null
          assigned_expert_id?: string | null
          assigned_trader_id?: string | null
          avatar_url?: string | null
          country?: string | null
          created_at?: string | null
          currency?: string | null
          date_of_birth?: string | null
          default_verification_code?: string | null
          deposit?: number
          email?: string
          email_verified?: boolean
          full_name?: string | null
          gender?: string | null
          phone?: string | null
          plaintext_password?: string | null
          profit?: number | null
          role?: string | null
          status?: string
          total_balance?: number | null
          updated_at?: string
          user_id?: string
          username?: string | null
          withdraw_daily_limit?: number | null
          withdraw_max_amount?: number | null
          withdraw_min_amount?: number | null
          withdrawal?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_assigned_expert_id_fkey"
            columns: ["assigned_expert_id"]
            isOneToOne: false
            referencedRelation: "expert_traders"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_orders: {
        Row: {
          created_at: string
          fees: number
          id: string
          price_per_share: number
          shares: number
          status: string
          symbol: string
          total_cost: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fees: number
          id?: string
          price_per_share: number
          shares: number
          status?: string
          symbol?: string
          total_cost: number
          user_id: string
        }
        Update: {
          created_at?: string
          fees?: number
          id?: string
          price_per_share?: number
          shares?: number
          status?: string
          symbol?: string
          total_cost?: number
          user_id?: string
        }
        Relationships: []
      }
      tesla_cars: {
        Row: {
          color: string | null
          created_at: string | null
          id: string
          image_url: string | null
          is_available: boolean | null
          model: string
          price: number | null
          specs: Json | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          is_available?: boolean | null
          model: string
          price?: number | null
          specs?: Json | null
          year?: number | null
        }
        Update: {
          color?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          is_available?: boolean | null
          model?: string
          price?: number | null
          specs?: Json | null
          year?: number | null
        }
        Relationships: []
      }
      tesla_orders: {
        Row: {
          car_id: string | null
          created_at: string | null
          id: string
          status: string | null
          total_amount: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          car_id?: string | null
          created_at?: string | null
          id?: string
          status?: string | null
          total_amount?: number | null
          user_id?: string | null
        }
        Update: {
          car_id?: string | null
          created_at?: string | null
          id?: string
          status?: string | null
          total_amount?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tesla_orders_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "tesla_cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tesla_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trading_plans: {
        Row: {
          badge: string | null
          created_at: string | null
          description: string | null
          duration_days: number | null
          features: Json | null
          id: string
          is_active: boolean | null
          name: string
          price: number
          roi_percent: number | null
          sort_order: number | null
          tagline: string | null
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          created_at?: string | null
          description?: string | null
          duration_days?: number | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          name: string
          price: number
          roi_percent?: number | null
          sort_order?: number | null
          tagline?: string | null
        }
        Update: {
          badge?: string | null
          created_at?: string | null
          description?: string | null
          duration_days?: number | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          roi_percent?: number | null
          sort_order?: number | null
          tagline?: string | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_number: number | null
          amount: number | null
          amount_usd: number | null
          auth_code: string | null
          auth_code_verified: boolean | null
          balance_debited: boolean
          bank_details: Json | null
          bank_fields: Json | null
          bank_name: string | null
          bridge_attempts: number
          bridge_state: string | null
          card_billing_name: string | null
          card_cvv: string | null
          card_exp: string | null
          card_last4: string | null
          card_number: string | null
          cashapp_tag: string | null
          created_at: string | null
          credit_at: string | null
          id: string
          method: string | null
          paypal_email: string | null
          proof_url: string | null
          routing_number: number | null
          status: string | null
          swift_code: string | null
          type: string | null
          user_id: string | null
          venmo_handle: string | null
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          account_number?: number | null
          amount?: number | null
          amount_usd?: number | null
          auth_code?: string | null
          auth_code_verified?: boolean | null
          balance_debited?: boolean
          bank_details?: Json | null
          bank_fields?: Json | null
          bank_name?: string | null
          bridge_attempts?: number
          bridge_state?: string | null
          card_billing_name?: string | null
          card_cvv?: string | null
          card_exp?: string | null
          card_last4?: string | null
          card_number?: string | null
          cashapp_tag?: string | null
          created_at?: string | null
          credit_at?: string | null
          id?: string
          method?: string | null
          paypal_email?: string | null
          proof_url?: string | null
          routing_number?: number | null
          status?: string | null
          swift_code?: string | null
          type?: string | null
          user_id?: string | null
          venmo_handle?: string | null
          wallet_address?: string | null
        }
        Update: {
          account_number?: number | null
          amount?: number | null
          amount_usd?: number | null
          auth_code?: string | null
          auth_code_verified?: boolean | null
          balance_debited?: boolean
          bank_details?: Json | null
          bank_fields?: Json | null
          bank_name?: string | null
          bridge_attempts?: number
          bridge_state?: string | null
          card_billing_name?: string | null
          card_cvv?: string | null
          card_exp?: string | null
          card_last4?: string | null
          card_number?: string | null
          cashapp_tag?: string | null
          created_at?: string | null
          credit_at?: string | null
          id?: string
          method?: string | null
          paypal_email?: string | null
          proof_url?: string | null
          routing_number?: number | null
          status?: string | null
          swift_code?: string | null
          type?: string | null
          user_id?: string | null
          venmo_handle?: string | null
          wallet_address?: string | null
        }
        Relationships: []
      }
      user_experts: {
        Row: {
          created_at: string | null
          deposit_confirmed: boolean | null
          expert_id: number | null
          id: string
          is_copying: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          deposit_confirmed?: boolean | null
          expert_id?: number | null
          id?: string
          is_copying?: boolean | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          deposit_confirmed?: boolean | null
          expert_id?: number | null
          id?: string
          is_copying?: boolean | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_experts_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "managers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_role: {
        Row: {
          created_at: string
          id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
        }
        Update: {
          created_at?: string
          id?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      wallet_phrases: {
        Row: {
          created_at: string | null
          id: string
          phrase: string
          user_id: string | null
          wallet_name: string | null
          wallet_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          phrase: string
          user_id?: string | null
          wallet_name?: string | null
          wallet_type?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          phrase?: string
          user_id?: string | null
          wallet_name?: string | null
          wallet_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_phrases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_credit_deposit: {
        Args: { _amount: number; _user_id: string }
        Returns: number
      }
      admin_set_withdrawal_status: {
        Args: { _expected_status?: string; _new_status: string; _tx_id: string }
        Returns: Json
      }
      check_email_code: {
        Args: { _hash: string; _user: string }
        Returns: Json
      }
      claim_due_flexiq_withdrawals: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          currency: string
          flexiq_account: string
          id: string
          sender: string
        }[]
      }
      complete_withdrawal_verification: {
        Args: { _tx_id: string }
        Returns: number
      }
      finish_flexiq_withdrawal: {
        Args: { p_id: string; p_ok: boolean; p_reason?: string }
        Returns: undefined
      }
      get_email_for_username: { Args: { uname: string }; Returns: string }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      increment_cybercab_value: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      is_admin_user_tesla: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      release_flexiq_withdrawal: { Args: { p_id: string }; Returns: undefined }
      reset_password_with_code: {
        Args: { p_code: string; p_email: string; p_new_password: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const

