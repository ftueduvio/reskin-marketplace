// =====================================================================================
// ReSkin Marketplace — TypeScript Database & RPC Types (khớp 100% Migrations 001–003)
// =====================================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// -------------------------------------------------------------------------------------
// Domain Enums & Literal Unions (khớp 100% CHECK constraints trong 001_reskin_schema.sql)
// -------------------------------------------------------------------------------------

export type SkinType = 'oily' | 'dry' | 'combination' | 'sensitive' | 'normal';
export type Undertone = 'Cool' | 'Warm' | 'Neutral';
export type ProductUndertone = Undertone | 'None';

export type ReactionStatus = 'safe' | 'irritated';
export type UsageSlot = 'AM' | 'PM' | 'BOTH';

export type CategorySlug =
  | 'sunscreen'
  | 'serum'
  | 'moisturizer'
  | 'cleanser'
  | 'lipstick'
  | 'cushion';

export type ProductCategory =
  | 'skincare_liquid'
  | 'bullet_lipstick'
  | 'liquid_lip_cushion';

export type VolumeTier = 'unopened_100' | '90-95%' | '60-80%' | '30-50%';

export type ProductStatus =
  | 'available'
  | 'reserved'
  | 'sold'
  | 'rejected_expired';

export type OfferDiscountPercent = 10 | 15 | 20;
export type OfferStatus = 'pending' | 'accepted' | 'rejected' | 'expired';

export type DeliveryMethod = 'delivery' | 'qr_handshake';

export type OrderStatus =
  | 'escrow_locked'
  | 'shipping'
  | 'meetup_scheduled'
  | 'inspection_24h'
  | 'completed'
  | 'disputed'
  | 'refunded';

export type WalletTxType =
  | 'topup'
  | 'escrow_lock'
  | 'escrow_release'
  | 'refund'
  | 'penalty_compensation'
  | 'penalty_deduction'
  | 'platform_fee'
  | 'shipping_fee';

export type DisputeReasonCode =
  | 'broken_leaking'
  | 'fake_batch_mismatch'
  | 'volume_deficit_30';

export type DisputeStatus =
  | 'open'
  | 'approved_refund'
  | 'rejected_release'
  | 'seller_misrep_penalty';

export type DisputeAction =
  | 'approve_fake_or_expired'
  | 'approve_volume_deficit'
  | 'buyer_no_show'
  | 'reject_false_dispute'
  | 'approve_shipping_damage';

export type VoucherDiscountType = 'fixed' | 'percent' | 'freeship';

export type NotificationType =
  | 'watchlist_match'
  | 'offer_received'
  | 'offer_accepted'
  | 'offer_rejected'
  | 'order_escrow_locked'
  | 'order_shipping'
  | 'order_delivered'
  | 'order_completed'
  | 'order_refunded'
  | 'dispute_opened'
  | 'dispute_resolved'
  | 'penalty'
  | 'wallet_topup'
  | 'pao_warning'
  | 'new_message'
  | 'system';

// -------------------------------------------------------------------------------------
// JSONB Payload Structures
// -------------------------------------------------------------------------------------

export interface DigitalSkinId {
  skin_type: SkinType;
  undertone: Undertone;
  irritation_history: string[];
  active_ingredients: string[];
  skin_concerns: string[];
  completed_at?: string;
}

export interface ReviewTagCount {
  tag: string;
  count: number;
}

// -------------------------------------------------------------------------------------
// Table Row / Insert / Update Interfaces (13 Tables + 1 Public View)
// -------------------------------------------------------------------------------------

export type ProfileRow = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  campus_area: string;
  digital_skin_id: DigitalSkinId | null;
  wallet_balance: number;
  escrow_held_balance: number;
  outstanding_penalty: number;
  trust_score: number;
  completed_orders_count: number;
  total_orders_count: number;
  avg_packing_minutes: number | null;
  is_banned: boolean;
  is_admin: boolean;
  no_show_strikes: number;
  voucher_banned_until: string | null;
  created_at: string;
  updated_at: string;
}

export type ProfileInsert = {
  id: string;
  full_name?: string;
  avatar_url?: string | null;
  campus_area?: string;
  digital_skin_id?: DigitalSkinId | null;
}

export type ProfileUpdate = {
  full_name?: string;
  avatar_url?: string | null;
  campus_area?: string;
  digital_skin_id?: DigitalSkinId | null;
}

export type PublicProfileRow = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  campus_area: string;
  trust_score: number;
  completed_orders_count: number;
  total_orders_count: number;
  completion_rate: number | null;
  avg_packing_minutes: number | null;
  is_banned: boolean;
  review_tags: ReviewTagCount[];
  review_count: number;
  created_at: string;
}

export type UserCabinetItemRow = {
  id: string;
  user_id: string;
  source_order_id: string | null;
  product_name: string;
  brand: string;
  inci_ingredients: string[];
  reaction_status: ReactionStatus;
  usage_slot: UsageSlot;
  opened_at: string | null;
  pao_months: number;
  created_at: string;
}

export type UserCabinetItemInsert = {
  id?: string;
  user_id: string;
  source_order_id?: string | null;
  product_name: string;
  brand?: string;
  inci_ingredients?: string[];
  reaction_status?: ReactionStatus;
  usage_slot?: UsageSlot;
  opened_at?: string | null;
  pao_months?: number;
}

export type UserCabinetItemUpdate = {
  product_name?: string;
  brand?: string;
  inci_ingredients?: string[];
  reaction_status?: ReactionStatus;
  usage_slot?: UsageSlot;
  opened_at?: string | null;
  pao_months?: number;
}

export type UserAllergenBlacklistRow = {
  id: string;
  user_id: string;
  inci_name: string;
  suspect_score: number;
  reason_note: string | null;
  updated_at: string;
}

export type UserAllergenBlacklistInsert = {
  id?: string;
  user_id: string;
  inci_name: string;
  suspect_score?: number;
  reason_note?: string | null;
}

export type UserAllergenBlacklistUpdate = {
  suspect_score?: number;
  reason_note?: string | null;
}

export type ProductRow = {
  id: string;
  seller_id: string;
  title: string;
  brand: string;
  category_slug: CategorySlug;
  product_category: ProductCategory;
  undertone: ProductUndertone;
  inci_ingredients: string[];
  key_highlights: string[];
  price: number;
  original_price: number | null;
  total_capacity_ml: number;
  remaining_capacity_ml: number;
  volume_tier: VolumeTier;
  is_opened: boolean;
  opened_at: string | null;
  expiry_date: string;
  pao_months: number;
  pass_reason: string | null;
  meetup_area: string;
  cover_photo_url: string | null;
  verification_photo_url: string | null;
  invoice_url: string | null;
  batch_code_url: string | null;
  batch_code_text: string | null;
  retailer_source: string | null;
  is_verified: boolean;
  status: ProductStatus;
  created_at: string;
}

export type ProductInsert = {
  id?: string;
  seller_id: string;
  title: string;
  brand: string;
  category_slug: CategorySlug;
  product_category: ProductCategory;
  undertone?: ProductUndertone;
  inci_ingredients?: string[];
  key_highlights?: string[];
  price: number;
  original_price?: number | null;
  total_capacity_ml: number;
  remaining_capacity_ml: number;
  volume_tier: VolumeTier;
  is_opened?: boolean;
  opened_at?: string | null;
  expiry_date: string;
  pao_months: number;
  pass_reason?: string | null;
  meetup_area?: string;
  cover_photo_url?: string | null;
  verification_photo_url?: string | null;
  invoice_url?: string | null;
  batch_code_url?: string | null;
  batch_code_text?: string | null;
  retailer_source?: string | null;
}

export type ProductUpdate = {
  title?: string;
  brand?: string;
  category_slug?: CategorySlug;
  product_category?: ProductCategory;
  undertone?: ProductUndertone;
  inci_ingredients?: string[];
  key_highlights?: string[];
  price?: number;
  original_price?: number | null;
  total_capacity_ml?: number;
  remaining_capacity_ml?: number;
  volume_tier?: VolumeTier;
  is_opened?: boolean;
  opened_at?: string | null;
  expiry_date?: string;
  pao_months?: number;
  pass_reason?: string | null;
  meetup_area?: string;
  cover_photo_url?: string | null;
  verification_photo_url?: string | null;
  invoice_url?: string | null;
  batch_code_url?: string | null;
  batch_code_text?: string | null;
  retailer_source?: string | null;
}

export type OfferRow = {
  id: string;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  discount_percent: OfferDiscountPercent;
  offered_price: number;
  status: OfferStatus;
  expires_at: string;
  created_at: string;
}

export type OfferInsert = {
  id?: string;
  product_id: string;
  buyer_id: string;
  discount_percent: OfferDiscountPercent;
  seller_id?: string;
  offered_price?: number;
}

export type OfferUpdate = {
  status?: Extract<OfferStatus, 'rejected' | 'expired'>;
}

export type OrderRow = {
  id: string;
  order_code: string;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  offer_id: string | null;
  item_price: number;
  shipping_fee: number;
  platform_fee: number;
  voucher_code: string | null;
  discount_amount: number;
  escrow_total: number;
  delivery_method: DeliveryMethod;
  shipping_address: string | null;
  meetup_location: string | null;
  meetup_time: string | null;
  qr_handshake_token: string | null;
  status: OrderStatus;
  packed_at: string | null;
  delivered_at: string | null;
  inspection_deadline_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Danh sách cột được cấp quyền SELECT cho role `authenticated` trên `public.orders`
 * (loại bỏ `qr_handshake_token` — phải lấy qua RPC `get_order_handshake_token`).
 */
export const ORDER_SAFE_COLUMNS =
  'id, order_code, product_id, buyer_id, seller_id, offer_id, item_price, shipping_fee, platform_fee, voucher_code, discount_amount, escrow_total, delivery_method, shipping_address, meetup_location, meetup_time, status, packed_at, delivered_at, inspection_deadline_at, completed_at, created_at, updated_at' as const;

export type SafeOrderRow = Omit<OrderRow, 'qr_handshake_token'>;

export type WalletTransactionRow = {
  id: string;
  user_id: string;
  order_id: string | null;
  tx_type: WalletTxType;
  amount: number;
  escrow_delta: number;
  balance_after: number;
  escrow_held_after: number;
  description: string;
  created_at: string;
}

export type DisputeRow = {
  id: string;
  order_id: string;
  reporter_id: string;
  reason_code: DisputeReasonCode;
  evidence_urls: string[];
  description: string | null;
  admin_note: string | null;
  status: DisputeStatus;
  created_at: string;
  resolved_at: string | null;
}

export type ReviewRow = {
  id: string;
  order_id: string;
  reviewer_id: string;
  seller_id: string;
  tags: string[];
  comment: string | null;
  created_at: string;
}

export type ReviewInsert = {
  id?: string;
  order_id: string;
  reviewer_id: string;
  seller_id: string;
  tags?: string[];
  comment?: string | null;
}

export type ReviewUpdate = {
  tags?: string[];
  comment?: string | null;
}

export type WatchlistRow = {
  id: string;
  user_id: string;
  keyword: string;
  brand: string | null;
  max_price: number | null;
  min_volume_tier: VolumeTier | null;
  is_active: boolean;
  created_at: string;
}

export type WatchlistInsert = {
  id?: string;
  user_id: string;
  keyword: string;
  brand?: string | null;
  max_price?: number | null;
  min_volume_tier?: VolumeTier | null;
  is_active?: boolean;
}

export type WatchlistUpdate = {
  keyword?: string;
  brand?: string | null;
  max_price?: number | null;
  min_volume_tier?: VolumeTier | null;
  is_active?: boolean;
}

export type NotificationRow = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export type NotificationUpdate = {
  is_read?: boolean;
}

export type VoucherRow = {
  code: string;
  description: string;
  discount_type: VoucherDiscountType;
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  allowed_delivery_method: DeliveryMethod | null;
  expires_at: string;
  is_active: boolean;
  created_at: string;
}

export type MessageRow = {
  id: string;
  product_id: string;
  sender_id: string;
  receiver_id: string;
  offer_id: string | null;
  content: string;
  is_filtered: boolean;
  created_at: string;
}

export type MessageInsert = {
  id?: string;
  product_id: string;
  sender_id: string;
  receiver_id: string;
  offer_id?: string | null;
  content: string;
}

// -------------------------------------------------------------------------------------
// RPC Return Payload Interfaces (khớp 100% 002_escrow_rpc.sql)
// -------------------------------------------------------------------------------------

export interface OrderSummaryResult {
  order_id: string;
  order_code: string;
  status: OrderStatus;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  offer_id: string | null;
  delivery_method: DeliveryMethod;
  item_price: number;
  shipping_fee: number;
  platform_fee: number;
  voucher_code: string | null;
  discount_amount: number;
  escrow_total: number;
  meetup_location: string | null;
  meetup_time: string | null;
  inspection_deadline_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface SimTopupWalletResult {
  transaction_id: string;
  amount: number;
  wallet_balance: number;
  escrow_held_balance: number;
}

export interface QuoteEscrowOrderResult {
  product_id: string;
  delivery_method: DeliveryMethod;
  item_price: number;
  shipping_fee: number;
  platform_fee: number;
  voucher_code: string | null;
  discount_amount: number;
  escrow_total: number;
  seller_payout: number;
  voucher_error: string | null;
  is_available: boolean;
}

export interface LockEscrowOrderResult extends OrderSummaryResult {
  qr_handshake_token: string | null;
  buyer_wallet_balance: number;
  buyer_escrow_held_balance: number;
}

export interface AcceptSmartOfferResult extends OrderSummaryResult {
  offer_id: string;
  discount_percent: OfferDiscountPercent;
  rejected_offer_count: number;
}

export interface ReleaseEscrowResult extends OrderSummaryResult {
  seller_payout: number;
  cabinet_item_id: string;
}

export interface ConfirmQrHandshakeResult extends ReleaseEscrowResult {
  handshake_confirmed_at: string;
}

export interface ResolveDisputeResult extends OrderSummaryResult {
  action: DisputeAction;
  dispute_status: DisputeStatus | null;
  buyer_refund: number;
  buyer_penalty: number;
  seller_payout: number;
  seller_penalty: number;
}

export interface OpenDisputeResult extends OrderSummaryResult {
  dispute_id: string;
}

export type WalletReconciliationRow = {
  user_id: string;
  full_name: string;
  wallet_balance: number;
  ledger_wallet_sum: number;
  escrow_held_balance: number;
  ledger_escrow_sum: number;
  active_orders_escrow: number;
  is_balanced: boolean;
}

// -------------------------------------------------------------------------------------
// Supabase Typed Client Schema
// -------------------------------------------------------------------------------------

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      user_cabinet_items: {
        Row: UserCabinetItemRow;
        Insert: UserCabinetItemInsert;
        Update: UserCabinetItemUpdate;
        Relationships: [
          {
            foreignKeyName: 'user_cabinet_items_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_cabinet_items_source_order_id_fkey';
            columns: ['source_order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      user_allergen_blacklist: {
        Row: UserAllergenBlacklistRow;
        Insert: UserAllergenBlacklistInsert;
        Update: UserAllergenBlacklistUpdate;
        Relationships: [
          {
            foreignKeyName: 'user_allergen_blacklist_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      products: {
        Row: ProductRow;
        Insert: ProductInsert;
        Update: ProductUpdate;
        Relationships: [
          {
            foreignKeyName: 'products_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      offers: {
        Row: OfferRow;
        Insert: OfferInsert;
        Update: OfferUpdate;
        Relationships: [
          {
            foreignKeyName: 'offers_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'offers_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'offers_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: OrderRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'orders_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_offer_id_fkey';
            columns: ['offer_id'];
            isOneToOne: false;
            referencedRelation: 'offers';
            referencedColumns: ['id'];
          },
        ];
      };
      wallet_transactions: {
        Row: WalletTransactionRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'wallet_transactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wallet_transactions_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      disputes: {
        Row: DisputeRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'disputes_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'disputes_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reviews: {
        Row: ReviewRow;
        Insert: ReviewInsert;
        Update: ReviewUpdate;
        Relationships: [
          {
            foreignKeyName: 'reviews_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_reviewer_id_fkey';
            columns: ['reviewer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      watchlists: {
        Row: WatchlistRow;
        Insert: WatchlistInsert;
        Update: WatchlistUpdate;
        Relationships: [
          {
            foreignKeyName: 'watchlists_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: NotificationRow;
        Insert: never;
        Update: NotificationUpdate;
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      vouchers: {
        Row: VoucherRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      messages: {
        Row: MessageRow;
        Insert: MessageInsert;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'messages_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_receiver_id_fkey';
            columns: ['receiver_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_offer_id_fkey';
            columns: ['offer_id'];
            isOneToOne: false;
            referencedRelation: 'offers';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      public_profiles: {
        Row: PublicProfileRow;
        Relationships: [];
      };
    };
    Functions: {
      sim_topup_wallet: {
        Args: {
          p_user_id: string;
          p_amount: number;
        };
        Returns: SimTopupWalletResult;
      };
      quote_escrow_order: {
        Args: {
          p_product_id: string;
          p_delivery_method: DeliveryMethod;
          p_voucher_code?: string | null;
        };
        Returns: QuoteEscrowOrderResult;
      };
      lock_escrow_order: {
        Args: {
          p_product_id: string;
          p_buyer_id: string;
          p_delivery_method: DeliveryMethod;
          p_shipping_address?: string | null;
          p_meetup_location?: string | null;
          p_meetup_time?: string | null;
          p_voucher_code?: string | null;
        };
        Returns: LockEscrowOrderResult;
      };
      accept_smart_offer_and_lock: {
        Args: {
          p_offer_id: string;
          p_seller_id: string;
          p_delivery_method: DeliveryMethod;
          p_shipping_address?: string | null;
          p_meetup_location?: string | null;
          p_meetup_time?: string | null;
        };
        Returns: AcceptSmartOfferResult;
      };
      confirm_qr_handshake: {
        Args: {
          p_order_id: string;
          p_token: string;
        };
        Returns: ConfirmQrHandshakeResult;
      };
      release_escrow_funds: {
        Args: {
          p_order_id: string;
        };
        Returns: ReleaseEscrowResult;
      };
      resolve_dispute_or_penalty: {
        Args: {
          p_order_id: string;
          p_action: DisputeAction;
          p_admin_note?: string | null;
        };
        Returns: ResolveDisputeResult;
      };
      mark_order_shipped: {
        Args: {
          p_order_id: string;
        };
        Returns: OrderSummaryResult;
      };
      mark_order_delivered: {
        Args: {
          p_order_id: string;
        };
        Returns: OrderSummaryResult;
      };
      open_dispute: {
        Args: {
          p_order_id: string;
          p_reason_code: DisputeReasonCode;
          p_evidence_urls: string[];
          p_description?: string | null;
        };
        Returns: OpenDisputeResult;
      };
      release_expired_inspections: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      sim_expire_inspection_window: {
        Args: {
          p_order_id: string;
        };
        Returns: ReleaseEscrowResult;
      };
      get_order_handshake_token: {
        Args: {
          p_order_id: string;
        };
        Returns: string;
      };
      get_watchlist_demand: {
        Args: {
          p_title: string;
          p_brand?: string | null;
        };
        Returns: number;
      };
      generate_pao_alerts: {
        Args: {
          p_as_of?: string;
        };
        Returns: number;
      };
      admin_wallet_reconciliation: {
        Args: Record<PropertyKey, never>;
        Returns: WalletReconciliationRow[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

// -------------------------------------------------------------------------------------
// Convenience Helper Types
// -------------------------------------------------------------------------------------

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];
export type Views<T extends keyof Database['public']['Views']> =
  Database['public']['Views'][T]['Row'];
export type RpcArgs<T extends keyof Database['public']['Functions']> =
  Database['public']['Functions'][T]['Args'];
export type RpcReturn<T extends keyof Database['public']['Functions']> =
  Database['public']['Functions'][T]['Returns'];
