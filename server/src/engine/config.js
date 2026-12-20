/**
 * Accepted ranges for user-entered credit-report details.
 */
export const INPUT_LIMITS = Object.freeze({
  score: { min: 300, max: 900 },
  lateCount: { min: 0, max: 50 },
  limitPaise: { min: 0, max: 10_000_000_000 }, // ₹10 crore in paise
  utilisationPct: { min: 0, max: 100 },
  oldestAccountYears: { min: 0, max: 60 },
  enquiries6m: { min: 0, max: 100 },
});

export const RECOMMENDED_UTILISATION_PCT = 30;
