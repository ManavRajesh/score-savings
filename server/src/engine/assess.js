import { buildPlan } from './plan.js';
import { buildScoreFactors } from './factors.js';

/**
 * Turns user-entered credit-report details into factor explanations and next steps.
 */
export function assess(input) {
  return {
    factors: buildScoreFactors(input),
    plan: buildPlan(input),
  };
}
