import type {
  DigitalSkinId,
  ReactionStatus,
  SkinType,
  Undertone,
  UsageSlot,
} from './database';
import type { AllergenCandidate } from '@/lib/domain/allergen';

export type ActionResult<T> =
  | { readonly ok: true; readonly data: T; readonly message?: string }
  | { readonly ok: false; readonly error: string };

export interface DigitalSkinIdInput {
  skin_type: SkinType;
  undertone: Undertone;
  irritation_history: string[];
  active_ingredients: string[];
  skin_concerns: string[];
}

export interface SavedDigitalSkinId {
  readonly skinId: DigitalSkinId;
  readonly persisted: boolean;
}

export interface CabinetItemInput {
  product_name: string;
  brand: string;
  inci_ingredients: string[];
  reaction_status: ReactionStatus;
  usage_slot: UsageSlot;
  opened_at: string | null;
  pao_months: number;
}

export interface ScannedPackaging {
  readonly brand: string;
  readonly product_name: string;
  readonly inci_ingredients: readonly string[];
  readonly pao_months: number;
  readonly source: 'sample' | 'vision';
  readonly readable?: boolean;
  readonly warning?: string;
}

export interface BarcodeProductPayload {
  readonly product_name: string;
  readonly brand: string;
  readonly image_url: string | null;
  readonly ingredients_text: string;
  readonly inci_ingredients: readonly string[];
}

export type BarcodeLookupResponse =
  | {
      readonly found: true;
      readonly type: 'qr_url';
      readonly url: string;
      readonly message: string;
    }
  | {
      readonly found: true;
      readonly type: 'barcode_product';
      readonly source: 'Open Beauty Facts';
      readonly code: string;
      readonly product: BarcodeProductPayload;
    }
  | {
      readonly found: false;
      readonly type: 'missing_inci';
      readonly code: string;
      readonly partialName: string | null;
      readonly partialBrand?: string | null;
      readonly imageUrl?: string | null;
      readonly message: string;
    };

export type ScanCosmeticInput =
  | { kind: 'sample'; sampleId: string }
  | { kind: 'image'; mimeType: 'image/webp' | 'image/jpeg' | 'image/png'; base64: string };

export interface BatchAuditBreakdown {
  readonly safeSet: readonly string[];
  readonly suspectSet: readonly string[];
  readonly eliminated: readonly string[];
  readonly remaining: readonly string[];
}

export interface BatchAuditResult {
  readonly savedCount: number;
  readonly updatedCount: number;
  readonly persisted: boolean;
  readonly breakdown: BatchAuditBreakdown;
  readonly suspects: readonly AllergenCandidate[];
}
