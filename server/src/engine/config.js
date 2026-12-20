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

export const LOAN_TYPES = Object.freeze({
  home: 'Home loan',
  auto_two_wheeler: 'Auto and two-wheeler loan',
  personal: 'Personal loan',
  consumer_durable: 'Consumer durable loan (phone or appliance EMI)',
  education: 'Education loan',
  gold: 'Gold loan',
  loan_against_property: 'Loan against property',
  overdraft: 'Overdraft',
  business: 'Business loan',
});

export const RECOMMENDED_UTILISATION_PCT = 30;
