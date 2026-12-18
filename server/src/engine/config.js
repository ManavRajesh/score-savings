/**
 * Single source of truth for illustrative credit-score-to-home-loan rate bands.
 * Rates are stored as integer basis points (100 bps = 1.00%).
 * Ordered from highest minScore to lowest so rateForScore finds the first match.
 */
export const BANDS = Object.freeze([
  { minScore: 800, maxScore: 900, rateBps: 850, label: '800+' },
  { minScore: 750, maxScore: 799, rateBps: 875, label: '750–799' },
  { minScore: 700, maxScore: 749, rateBps: 900, label: '700–749' },
  { minScore: 650, maxScore: 699, rateBps: 975, label: '650–699' },
  { minScore: 300, maxScore: 649, rateBps: 1050, label: 'Below 650' },
]);

/**
 * Single source of truth for validated assessment input limits and tenure range.
 */
export const INPUT_LIMITS = Object.freeze({
  score: { min: 300, max: 900 },
  lateCount: { min: 0, max: 50 },
  limitPaise: { min: 0, max: 10_000_000_000 }, // ₹10 crore in paise
  utilisationPct: { min: 0, max: 100 },
  oldestAccountYears: { min: 0, max: 60 },
  enquiries6m: { min: 0, max: 100 },
  loanPaise: { min: 50_000_000, max: 10_000_000_000 }, // ₹5 lakh to ₹10 crore in paise
});

export const TENURE_RANGE = Object.freeze({
  min: 5,
  max: 30,
  default: 20,
});

/**
 * Returns the illustrative annual interest rate in basis points for a credit score.
 */
export function rateForScore(score) {
  const clamped = Math.min(900, Math.max(300, Math.trunc(score)));
  const band = BANDS.find((b) => clamped >= b.minScore);
  return band ? band.rateBps : 1050;
}
