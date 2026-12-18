import { buildPlan } from './plan.js';
import { projectSavings } from './savings.js';

/**
 * Runs a full credit assessment: ranked actions, projected score, and loan savings.
 */
export function assess(input) {
  const plan = buildPlan(input);
  const totalGain = plan.reduce((sum, action) => sum + action.estimatedGain, 0);
  const rawProjectedScore = input.score + totalGain;
  const projectedScore = Math.min(900, rawProjectedScore);

  const cappedAt900 = rawProjectedScore > 900;
  const alreadyInTopBand = input.score >= 800;

  const savings = projectSavings({
    score: input.score,
    projectedScore,
    loanPaise: input.loanPaise,
    tenureYears: input.tenureYears,
  });

  return {
    plan,
    totalGain,
    projectedScore,
    cappedAt900,
    alreadyInTopBand,
    savings,
  };
}
