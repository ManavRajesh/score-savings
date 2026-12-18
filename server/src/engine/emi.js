/**
 * Single rounding boundary for monetary amounts in the engine.
 * Rule: compute the floating-point EMI with plain Math.pow, then round ONCE
 * to the nearest integer paisa here so all returned/stored money stays integer paise.
 */
export function roundPaise(x) {
  return Math.round(x);
}

/**
 * Computes monthly reducing-balance EMI in integer paise.
 * annualRateBps is in basis points (e.g., 900 bps = 9.00% per annum).
 */
export function emiPaise(principalPaise, annualRateBps, tenureYears) {
  const months = tenureYears * 12;
  if (principalPaise <= 0 || months <= 0) {
    return 0;
  }

  if (annualRateBps === 0) {
    return roundPaise(principalPaise / months);
  }

  // Convert annual basis points to monthly decimal rate: (bps / 100) / 1200 = bps / 120000
  const monthlyRate = annualRateBps / 120_000;
  const factor = Math.pow(1 + monthlyRate, months);
  const rawEmi = (principalPaise * monthlyRate * factor) / (factor - 1);

  return roundPaise(rawEmi);
}
