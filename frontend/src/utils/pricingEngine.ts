export const MIN_BOOK_PRICE_KES = 70;
export const MAX_BOOK_PRICE_KES = 110;
export const BOOK_PRICE_STEP_KES = 5;
export const PDF_EXPORT_FEE_KES = 15;
export const MAX_ALGORITHMIC_DISCOUNT_PERCENT = 30;
export const MIN_DISCOUNTED_PRICE_KES = 50;
export const CURRENT_POLICY_VERSION = '2026-12-v1';

export type AudioPlanId = 'audio_weekly' | 'audio_monthly' | 'audio_quarterly';

export interface AudioSubscriptionPlan {
  id: AudioPlanId;
  name: string;
  tagline: string;
  kesPrice: number;
  durationDays: number;
  popular?: boolean;
  savingsBadge?: string;
}

export const AUDIO_SUBSCRIPTION_PLANS: AudioSubscriptionPlan[] = [
  {
    id: 'audio_weekly',
    name: 'Weekly Audio Pass',
    tagline: '7 days of unlimited Read Aloud listening',
    kesPrice: 45,
    durationDays: 7,
  },
  {
    id: 'audio_monthly',
    name: 'Monthly Audio Pass',
    tagline: '30 days unlimited · Voice picker & Sleep Timer',
    kesPrice: 120,
    durationDays: 30,
    popular: true,
    savingsBadge: 'Save 38%',
  },
  {
    id: 'audio_quarterly',
    name: 'Quarterly Audio Pass',
    tagline: '90 days unlimited · Best value (KES 100/mo)',
    kesPrice: 300,
    durationDays: 90,
    savingsBadge: 'Best Value',
  },
];

export function getAudioSubscriptionPlan(planId: string): AudioSubscriptionPlan | undefined {
  return AUDIO_SUBSCRIPTION_PLANS.find((p) => p.id === planId);
}

export function snapToBookPriceBand(rawPrice: number): number {
  if (!Number.isFinite(rawPrice)) return 85;
  const clamped = Math.min(MAX_BOOK_PRICE_KES, Math.max(MIN_BOOK_PRICE_KES, rawPrice));
  return Math.round(clamped / BOOK_PRICE_STEP_KES) * BOOK_PRICE_STEP_KES;
}

export function isValidBookPriceBand(rawPrice: number): boolean {
  return (
    Number.isFinite(rawPrice) &&
    rawPrice >= MIN_BOOK_PRICE_KES &&
    rawPrice <= MAX_BOOK_PRICE_KES &&
    rawPrice % BOOK_PRICE_STEP_KES === 0
  );
}

export interface BehaviorSignals {
  bookClicks: Record<string, number>;
  categoryClicks: Record<string, number>;
  wishlistBookIds: string[];
  purchasedOrderCount: number;
  purchasedCategories: string[];
  cartSize: number;
}

export interface AlgorithmicPriceResult {
  baseKesPrice: number;
  finalKesPrice: number;
  discountPercent: number;
  savingsKes: number;
  badgeLabel: string | null;
  reasons: string[];
}

export function computeAlgorithmicBookPrice(params: {
  bookId: string;
  category: string;
  rawBaseKesPrice: number;
  promoDiscountPercent?: number;
  signals?: Partial<BehaviorSignals>;
}): AlgorithmicPriceResult {
  const baseKesPrice = snapToBookPriceBand(params.rawBaseKesPrice);
  const signals = params.signals || {};

  const reasons: string[] = [];
  let behaviorDiscount = 0;

  const bookClicks = Math.min(20, Math.max(0, Number(signals.bookClicks?.[params.bookId] || 0)));
  const categoryKey = (params.category || '').trim().toLowerCase();
  const catClicks = Math.min(
    50,
    Math.max(
      0,
      Number(
        signals.categoryClicks?.[params.category] ??
          signals.categoryClicks?.[categoryKey] ??
          0
      )
    )
  );

  if (bookClicks >= 3) {
    behaviorDiscount += 10;
    reasons.push('High Interest (-10%)');
  } else if (bookClicks >= 2) {
    behaviorDiscount += 5;
    reasons.push('Viewed Again (-5%)');
  } else if (catClicks >= 3) {
    behaviorDiscount += 5;
    reasons.push(`${params.category} Explorer (-5%)`);
  }

  const paidOrders = Math.max(0, Number(signals.purchasedOrderCount || 0));
  if (paidOrders >= 5) {
    behaviorDiscount += 12;
    reasons.push('Gold Reader Loyalty (-12%)');
  } else if (paidOrders >= 2) {
    behaviorDiscount += 8;
    reasons.push('Silver Reader Loyalty (-8%)');
  } else if (paidOrders >= 1) {
    behaviorDiscount += 5;
    reasons.push('Returning Reader (-5%)');
  }

  const purchasedCats = (signals.purchasedCategories || []).map((c) => c.toLowerCase());
  if (categoryKey && purchasedCats.includes(categoryKey)) {
    behaviorDiscount += 3;
    reasons.push('Genre Affinity (-3%)');
  }

  const wishlisted = (signals.wishlistBookIds || []).includes(params.bookId);
  if (wishlisted) {
    behaviorDiscount += 5;
    reasons.push('Wishlist Perk (-5%)');
  }

  const cartSize = Math.max(0, Number(signals.cartSize || 0));
  if (cartSize >= 3) {
    behaviorDiscount += 10;
    reasons.push('3+ Books Bundle (-10%)');
  } else if (cartSize === 2) {
    behaviorDiscount += 5;
    reasons.push('2-Book Bundle (-5%)');
  }

  const promoPct = Math.max(0, Math.min(30, Number(params.promoDiscountPercent || 0)));
  if (promoPct > 0) {
    reasons.unshift(`Featured Offer (-${promoPct}%)`);
  }

  const discountPercent = Math.min(
    MAX_ALGORITHMIC_DISCOUNT_PERCENT,
    Math.max(promoPct, behaviorDiscount) +
      (promoPct > 0 && behaviorDiscount > 0 ? Math.min(5, Math.floor(behaviorDiscount / 2)) : 0)
  );

  const rawFinal = Math.round(baseKesPrice * (1 - discountPercent / 100));
  const finalKesPrice =
    discountPercent > 0 ? Math.max(MIN_DISCOUNTED_PRICE_KES, rawFinal) : baseKesPrice;
  const effectiveDiscount =
    baseKesPrice > 0 ? Math.round(((baseKesPrice - finalKesPrice) / baseKesPrice) * 100) : 0;

  return {
    baseKesPrice,
    finalKesPrice,
    discountPercent: effectiveDiscount,
    savingsKes: Math.max(0, baseKesPrice - finalKesPrice),
    badgeLabel: effectiveDiscount > 0 ? `-${effectiveDiscount}% For You` : null,
    reasons: effectiveDiscount > 0 ? reasons : [],
  };
}
