import { rateForScore } from './config.js';
import { emiPaise } from './emi.js';

/**
 * Projects interest rate band improvement and home loan EMI savings in integer paise.
 */
export function projectSavings({ score, projectedScore, loanPaise, tenureYears }) {
  const currentRateBps = rateForScore(score);
  const projectedRateBps = rateForScore(projectedScore);

  const currentEmiPaise = emiPaise(loanPaise, currentRateBps, tenureYears);
  const projectedEmiPaise = emiPaise(loanPaise, projectedRateBps, tenureYears);

  const savingMonthlyPaise = Math.max(0, currentEmiPaise - projectedEmiPaise);
  const months = tenureYears * 12;
  const savingTotalPaise = savingMonthlyPaise * months;

  return {
    currentRateBps,
    projectedRateBps,
    savingMonthlyPaise,
    savingTotalPaise,
  };
}
