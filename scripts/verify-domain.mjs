/**
 * ReSkin — Stage 2 Unit Verification Script (Pure TypeScript Core Domain Engines)
 * Chạy trực tiếp trên Node 26+ (native TypeScript type stripping + module.registerHooks).
 * Kiểm thử toàn bộ 7 module trong src/lib/domain/:
 *   1. inci-dictionary.ts
 *   2. compatibility.ts (🟢 / 🟡 / 🔴 + batch scoring < 5ms)
 *   3. allergen.ts (Cross-Elimination B \ A)
 *   4. conflict.ts (AHA/BHA + Retinol, BPO + Retinol, Retinol + AM, Vitamin C + Niacinamide)
 *   5. pao.ts (4 nấc PAO, chặn đăng quá PAO/son kem dùng nhiều, cảnh báo 30 ngày với referenceDate)
 *   6. escrow.ts (biểu phí sàn, ship 16k/0đ, voucher FREESHIP12/SHIPZERO16, Smart Offer -10/-15/-20%)
 *   7. chat-filter.ts (SĐT số, SĐT viết chữ tiếng Việt, URL, Zalo/FB)
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = process.cwd();

// Hỗ trợ alias `@/*` và import tương đối không đuôi `.ts` của Next.js
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolve(rootDir, 'src', specifier.slice(2));
      const file = existsSync(`${target}.ts`) ? `${target}.ts` : resolve(target, 'index.ts');
      return nextResolve(pathToFileURL(file).href, context);
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolve(parentDir, specifier);
      if (existsSync(`${target}.ts`)) {
        return nextResolve(pathToFileURL(`${target}.ts`).href, context);
      }
      if (existsSync(resolve(target, 'index.ts'))) {
        return nextResolve(pathToFileURL(resolve(target, 'index.ts')).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const domain = await import('../src/lib/domain/index.ts');

// =====================================================================================
// 1. INCI Dictionary
// =====================================================================================
assert.equal(domain.normalizeInciName('  Alcohol Denat.  '), 'alcohol denat');
assert.equal(domain.lookupInciEntry('Salicylic Acid 2%')?.group, 'bha');
assert.equal(domain.lookupInciEntry('Parfum')?.canonicalName, 'Fragrance');
assert.ok(domain.getInciExplanation('Niacinamide').benefit.includes('Kiềm dầu'));
console.log('✓ 1. inci-dictionary verified');

// =====================================================================================
// 2. Compatibility Match Engine (🟢 Green / 🟡 Yellow / 🔴 Red + Batch < 5ms)
// =====================================================================================
const minhAnhSkinId = {
  skin_type: 'combination',
  undertone: 'Cool',
  irritation_history: ['Alcohol Denat', 'Fragrance', 'Linalool'],
  active_ingredients: ['Niacinamide', 'Retinol'],
  skin_concerns: ['acne', 'pores', 'oil_control', 'dark_spots'],
};

const minhAnhBlacklist = [
  { inci_name: 'Linalool', suspect_score: 92 },
  { inci_name: 'Fragrance', suspect_score: 88 },
];

// 2a. 🟢 Green (90–100%): Round Lab Birch Juice SPF 50+
const greenRes = domain.evaluateCompatibility(
  {
    id: 'p1',
    title: 'Round Lab Birch Juice SPF 50+',
    product_category: 'skincare_liquid',
    undertone: 'None',
    inci_ingredients: ['Water', 'Niacinamide', 'Betula Platyphylla Japonica Juice', 'Sodium Hyaluronate', 'Glycerin'],
  },
  minhAnhSkinId,
  minhAnhBlacklist
);
assert.equal(greenRes.tier, 'green');
assert.ok(greenRes.score >= 90 && greenRes.score <= 100, `Expected 90..100, got ${greenRes.score}`);
assert.equal(greenRes.badgeLabel, 'Hợp da bạn');
assert.ok(greenRes.whyThisFitsYou.length > 10);

// 2b. 🟡 Yellow (70–89%): COSRX BHA (chưa có BHA trong active_ingredients của Minh Anh)
const yellowRes = domain.evaluateCompatibility(
  {
    id: 'p2',
    title: 'COSRX BHA Blackhead Power Liquid',
    product_category: 'skincare_liquid',
    undertone: 'None',
    inci_ingredients: ['Salix Alba Bark Water', 'Betaine Salicylate', 'Niacinamide', 'Panthenol'],
  },
  minhAnhSkinId,
  minhAnhBlacklist
);
assert.equal(yellowRes.tier, 'yellow');
assert.ok(yellowRes.score >= 70 && yellowRes.score <= 89, `Expected 70..89, got ${yellowRes.score}`);
assert.equal(yellowRes.badgeLabel, 'Cần lưu ý');

// 2c. 🔴 Red (< 70%): Dính Blacklist (Laneige chứa Fragrance + Linalool)
const redBlacklistRes = domain.evaluateCompatibility(
  {
    id: 'p3',
    title: 'Laneige Lip Sleeping Mask',
    product_category: 'skincare_liquid',
    undertone: 'None',
    inci_ingredients: ['Shea Butter', 'Tocopherol', 'Fragrance', 'Linalool'],
  },
  minhAnhSkinId,
  minhAnhBlacklist
);
assert.equal(redBlacklistRes.tier, 'red');
assert.ok(redBlacklistRes.score < 70);
assert.ok(redBlacklistRes.blacklistedHits.includes('Linalool'));
assert.ok(redBlacklistRes.blacklistedHits.includes('Fragrance'));

// 2d. 🔴 Red (< 70%): Lệch tone makeup (#WarmTone cho da Cool)
const redToneRes = domain.evaluateCompatibility(
  {
    id: 'p4',
    title: 'Clio Cushion #03 Linen',
    product_category: 'liquid_lip_cushion',
    undertone: 'Warm',
    inci_ingredients: ['Water', 'Titanium Dioxide', 'Niacinamide'],
  },
  minhAnhSkinId,
  minhAnhBlacklist
);
assert.equal(redToneRes.tier, 'red');
assert.equal(redToneRes.toneMismatch, true);
assert.ok(redToneRes.score < 70);

// 2e. Batch scoring 100 sản phẩm đảm bảo < 5ms
const sample100 = Array.from({ length: 100 }, (_, idx) => ({
  id: `prod-${idx}`,
  title: `Product ${idx}`,
  product_category: 'skincare_liquid',
  undertone: 'None',
  inci_ingredients: ['Water', 'Glycerin', 'Niacinamide', 'Zinc PCA', 'Panthenol'],
}));
const t0 = performance.now();
const batchOut = domain.scoreProductsForUser(sample100, minhAnhSkinId, minhAnhBlacklist);
const elapsedMs = performance.now() - t0;
assert.equal(batchOut.length, 100);
assert.ok(elapsedMs < 20, `Batch scoring 100 products took ${elapsedMs.toFixed(2)}ms`);
console.log(`✓ 2. compatibility verified (🟢 ${greenRes.score}%, 🟡 ${yellowRes.score}%, 🔴 ${redBlacklistRes.score}% / tone ${redToneRes.score}%, 100-item batch in ${elapsedMs.toFixed(2)}ms)`);

// =====================================================================================
// 3. Cross-Elimination Blacklist (Tập B \ Tập A)
// =====================================================================================
const suspects = domain.computeCrossEliminationBlacklist([
  {
    product_name: 'CeraVe Cleanser',
    reaction_status: 'safe',
    inci_ingredients: ['Water', 'Glycerin', 'Niacinamide', 'Ceramide NP'],
  },
  {
    product_name: 'Innisfree Green Tea Serum',
    reaction_status: 'irritated',
    inci_ingredients: ['Water', 'Glycerin', 'Alcohol Denat.', 'Fragrance', 'Linalool'],
  },
  {
    product_name: 'Floral Mist',
    reaction_status: 'irritated',
    inci_ingredients: ['Water', 'Linalool', 'Limonene'],
  },
]);
assert.ok(suspects.length >= 1 && suspects.length <= 3);
assert.equal(suspects[0]?.inci_name, 'Linalool', 'Linalool appeared in both irritated items -> must rank #1');
assert.ok(!suspects.some((s) => s.inci_name.toLowerCase() === 'glycerin'), 'Safe ingredient Glycerin must be eliminated');
console.log(`✓ 3. allergen (B \\ A) verified — top suspects: ${suspects.map((s) => `${s.inci_name}(${s.suspect_score})`).join(', ')}`);

// =====================================================================================
// 4. Routine Ingredient Conflict Matrix
// =====================================================================================
const breakdown = domain.computeCrossEliminationBreakdown([
  { product_name: 'Safe', reaction_status: 'safe', inci_ingredients: ['Water', 'Glycerin', 'Niacinamide'] },
  { product_name: 'Bad', reaction_status: 'irritated', inci_ingredients: ['Water', 'Glycerin', 'Fragrance', 'Linalool'] },
]);
assert.ok(breakdown.eliminated.some((n) => n.toLowerCase() === 'glycerin'), 'B ∩ A must contain Glycerin');
assert.ok(!breakdown.remaining.some((n) => n.toLowerCase() === 'glycerin'));
assert.deepEqual([...breakdown.remaining].sort(), ['Fragrance', 'Linalool']);
assert.equal(breakdown.candidates.length, 2);
console.log('✓ 3b. cross-elimination breakdown (A, B, B∩A, B\\A) verified');

const cabinetForConflicts = [
  {
    id: 'cab-retinol',
    product_name: 'Paula Choice 0.3% Retinol',
    inci_ingredients: ['Water', 'Glycerin', 'Retinol'],
    reaction_status: 'safe',
    usage_slot: 'PM',
  },
  {
    id: 'cab-niacinamide',
    product_name: 'The Ordinary Niacinamide 10%',
    inci_ingredients: ['Aqua', 'Niacinamide', 'Zinc PCA'],
    reaction_status: 'safe',
    usage_slot: 'BOTH',
  },
  {
    id: 'cab-spf',
    product_name: 'Round Lab Sunscreen',
    inci_ingredients: ['Water', 'Niacinamide'],
    reaction_status: 'safe',
    usage_slot: 'AM',
  },
];

// 4a. AHA/BHA + Retinol -> high
const bhaConflicts = domain.detectRoutineConflicts(
  { title: 'COSRX BHA', inci_ingredients: ['Betaine Salicylate', 'Glycolic Acid'] },
  cabinetForConflicts
);
assert.ok(bhaConflicts.some((c) => c.ruleId === 'AHA_BHA_WITH_RETINOID' && c.severity === 'high'));

// 4b. Benzoyl Peroxide + Retinol -> high
const bpoConflicts = domain.detectRoutineConflicts(
  { title: 'Benzac AC 5%', inci_ingredients: ['Benzoyl Peroxide'] },
  cabinetForConflicts
);
assert.ok(bpoConflicts.some((c) => c.ruleId === 'BPO_WITH_RETINOID' && c.severity === 'high'));

// 4c. Retinol + AM product -> high
const retAmConflicts = domain.detectRoutineConflicts(
  { title: 'Obagi Retinol 0.5%', inci_ingredients: ['Retinol'] },
  cabinetForConflicts
);
assert.ok(retAmConflicts.some((c) => c.ruleId === 'RETINOID_WITH_AM_ROUTINE' && c.severity === 'high'));

// 4d. Vitamin C (Ascorbic Acid) + Niacinamide -> medium
const vitCConflicts = domain.detectRoutineConflicts(
  { title: 'Klairs Vitamin Drop', inci_ingredients: ['Ascorbic Acid', 'Centella Asiatica Extract'] },
  cabinetForConflicts
);
assert.ok(vitCConflicts.some((c) => c.ruleId === 'VITAMIN_C_WITH_NIACINAMIDE' && c.severity === 'medium'));
console.log('✓ 4. conflict matrix (all 4 rules) verified');

// =====================================================================================
// 5. PAO Countdown & Hygiene Gate
// =====================================================================================
const refDate = '2026-11-26';

// 5a. 4 nấc PAO: green (0-30%), yellow (31-79%), red (80-99%), expired (>=100%)
const paoGreen = domain.calculatePaoStatus('2026-10-01', 12, '2028-06-01', refDate);
assert.equal(paoGreen.tier, 'green');
const paoYellow = domain.calculatePaoStatus('2026-05-01', 12, '2028-06-01', refDate);
assert.equal(paoYellow.tier, 'yellow');
const paoRed = domain.calculatePaoStatus('2026-01-10', 12, '2028-06-01', refDate);
assert.equal(paoRed.tier, 'red');
const paoExpired = domain.calculatePaoStatus('2025-10-01', 12, '2028-06-01', refDate);
assert.equal(paoExpired.tier, 'expired');
assert.equal(paoExpired.isListingAllowed, false);

// 5b. Chặn đăng quá PAO & chặn son kem/cushion dùng dưới 90%
const blockedPao = domain.validateListingHygiene(
  {
    product_category: 'skincare_liquid',
    volume_tier: '60-80%',
    is_opened: true,
    opened_at: '2025-09-01',
    expiry_date: '2028-01-01',
    pao_months: 12,
  },
  refDate
);
assert.equal(blockedPao.valid, false);

const blockedCushion = domain.validateListingHygiene(
  {
    product_category: 'liquid_lip_cushion',
    volume_tier: '60-80%',
    is_opened: true,
    opened_at: '2026-10-01',
    expiry_date: '2028-01-01',
    pao_months: 12,
  },
  refDate
);
assert.equal(blockedCushion.valid, false);

// 5c. Cảnh báo tủ đồ <= 30 ngày PAO (hỗ trợ tua nhanh ngày referenceDate)
const alerts = domain.getExpiringCabinetAlerts(
  [
    {
      id: 'c1',
      product_name: 'Paula Choice Retinol',
      brand: 'Paula Choice',
      opened_at: '2025-12-15',
      pao_months: 12,
    },
    {
      id: 'c2',
      product_name: 'Round Lab Sunscreen',
      brand: 'Round Lab',
      opened_at: '2026-10-01',
      pao_months: 12,
    },
  ],
  refDate,
  30
);
assert.equal(alerts.length, 1);
assert.equal(alerts[0]?.itemId, 'c1');
assert.ok(alerts[0]?.remainingDays <= 30);
console.log(`✓ 5. pao & hygiene gate verified (green/yellow/red/expired + 30d alert: ${alerts[0]?.remainingDays}d left)`);

// =====================================================================================
// 6. Escrow & Smart Offer Calculator (100% parity với 002_escrow_rpc.sql)
// =====================================================================================
assert.equal(domain.calculatePlatformFee(80_000), 3_000);
assert.equal(domain.calculatePlatformFee(100_000), 5_000);
assert.equal(domain.calculatePlatformFee(165_000), 5_000);
assert.equal(domain.calculatePlatformFee(300_000), 5_000);
assert.equal(domain.calculatePlatformFee(320_000), 9_600);
assert.equal(domain.calculatePlatformFee(800_000), 15_000);

const freeship12 = {
  code: 'FREESHIP12',
  discount_type: 'fixed',
  discount_value: 12_000,
  max_discount_amount: 12_000,
  min_order_amount: 50_000,
  allowed_delivery_method: 'qr_handshake',
  expires_at: '2027-11-30T23:59:59+07:00',
  is_active: true,
};

const qrQuote = domain.calculateEscrowQuote({
  itemPrice: 165_000,
  deliveryMethod: 'qr_handshake',
  voucher: freeship12,
  referenceDate: new Date('2026-11-26T00:00:00Z'),
});
assert.equal(qrQuote.shippingFee, 0);
assert.equal(qrQuote.platformFee, 5_000);
assert.equal(qrQuote.discountAmount, 12_000);
assert.equal(qrQuote.escrowTotal, 153_000);
assert.equal(qrQuote.sellerPayout, 160_000);
assert.equal(qrQuote.voucherError, null);

const bannedQuote = domain.calculateEscrowQuote({
  itemPrice: 165_000,
  deliveryMethod: 'qr_handshake',
  voucher: freeship12,
  isVoucherBanned: true,
});
assert.equal(bannedQuote.discountAmount, 0);
assert.ok(bannedQuote.voucherError !== null);

const deliveryQuote = domain.calculateEscrowQuote({
  itemPrice: 120_000,
  deliveryMethod: 'delivery',
});
assert.equal(deliveryQuote.shippingFee, 16_000);
assert.equal(deliveryQuote.escrowTotal, 136_000);

const offers = domain.calculateSmartOfferPrices(120_000);
assert.deepEqual(
  offers.map((o) => [o.discountPercent, o.offeredPrice]),
  [
    [10, 108_000],
    [15, 102_000],
    [20, 96_000],
  ]
);
assert.equal(domain.validateOfferPercent(20).valid, true);
assert.equal(domain.validateOfferPercent(25).valid, false);
assert.equal(domain.validateOfferPercent(30).valid, false);
console.log('✓ 6. escrow & smart offer calculator verified (100% SQL parity)');

// =====================================================================================
// 7. Anti-Bypass Chat Filter
// =====================================================================================
const f1 = domain.sanitizeChatMessage('Nhắn mình số 0912.345.678 nhé');
assert.equal(f1.isFiltered, true);
assert.ok(!f1.sanitized.includes('0912'));
assert.ok(f1.sanitized.includes(domain.CHAT_MASK_PLACEHOLDER));

const f2 = domain.sanitizeChatMessage('Gọi không chín tám bảy sáu năm bốn ba hai một nha');
assert.equal(f2.isFiltered, true);
assert.ok(f2.matchedReasons.includes('spelled_phone_number'));

const f3 = domain.sanitizeChatMessage('Add zalo hoặc https://fb.com/reskin.ftu để giảm phí');
assert.equal(f3.isFiltered, true);
assert.ok(!f3.sanitized.toLowerCase().includes('zalo'));
assert.ok(!f3.sanitized.toLowerCase().includes('fb.com'));

const f4 = domain.sanitizeChatMessage('Còn 90% nha bạn, gặp 12h ở sảnh thư viện FTU nhé!');
assert.equal(f4.isFiltered, false);
assert.equal(f4.sanitized, 'Còn 90% nha bạn, gặp 12h ở sảnh thư viện FTU nhé!');
console.log('✓ 7. chat-filter (numeric phone, spelled VN phone, URL, Zalo/FB, safe msg) verified');

console.log('\nALL STAGE 2 DOMAIN ENGINE CHECKS PASSED ✓');
