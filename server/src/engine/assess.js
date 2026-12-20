import { buildPlan } from './plan.js';

/**
 * Turns user-entered credit-report details into a practical action plan.
 */
export function assess(input) {
  return { plan: buildPlan(input) };
}
