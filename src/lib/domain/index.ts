// =====================================================================================
// ReSkin Core Domain Engines — Barrel Export (Thuần TypeScript, 0ms latency)
// =====================================================================================

export {
  INCI_DICTIONARY,
  INERT_BASE_INGREDIENTS,
  classifyInciList,
  getAllergenWeight,
  getInciExplanation,
  lookupInciEntry,
  normalizeInciName,
  type ClassifiedInciProfile,
  type InciEntry,
  type InciExplanation,
  type InciGroup,
} from './inci-dictionary';

export {
  evaluateCompatibility,
  scoreProductsForUser,
  type BlacklistEntryInput,
  type CompatibilityBadgeLabel,
  type CompatibilityProductInput,
  type CompatibilityResult,
  type CompatibilityTier,
  type ScoredProduct,
} from './compatibility';

export {
  computeCrossEliminationBlacklist,
  computeCrossEliminationBreakdown,
  type AllergenCabinetItemInput,
  type AllergenCandidate,
  type CrossEliminationBreakdown,
  type CrossEliminationOptions,
} from './allergen';

export {
  detectRoutineConflicts,
  type ConflictRuleId,
  type ConflictSeverity,
  type RoutineCabinetItemInput,
  type RoutineConflict,
  type RoutineTargetProductInput,
} from './conflict';

export {
  calculatePaoStatus,
  getExpiringCabinetAlerts,
  validateListingHygiene,
  type ExpiringCabinetAlert,
  type ListingHygieneInput,
  type ListingHygieneResult,
  type PaoCabinetItemInput,
  type PaoStatusResult,
  type PaoTier,
} from './pao';

export {
  ALLOWED_OFFER_DISCOUNTS,
  DELIVERY_SHIPPING_FEE,
  NO_SHOW_PENALTY_AMOUNT,
  QR_HANDSHAKE_SHIPPING_FEE,
  calculateEscrowQuote,
  calculatePlatformFee,
  calculateSmartOfferPrices,
  validateOfferPercent,
  type EscrowQuoteInput,
  type EscrowQuoteResult,
  type OfferValidationResult,
  type SmartOfferOption,
  type VoucherRuleInput,
} from './escrow';

export {
  CHAT_MASK_PLACEHOLDER,
  sanitizeChatMessage,
  type ChatFilterReason,
  type ChatFilterResult,
} from './chat-filter';
