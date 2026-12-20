import { describe, expect, it } from 'vitest';
import { assess } from '../src/engine/assess.js';
import {
  INPUT_LIMITS,
  RECOMMENDED_UTILISATION_PCT,
} from '../src/engine/config.js';
import { buildScoreFactors } from '../src/engine/factors.js';
import { buildPlan } from '../src/engine/plan.js';

const BASE_INPUT = {
  score: 690,
  reportDate: '2026-12-01',
  lateCount: 1,
  limitPaise: 20_000_000,
  utilisationPct: 65,
  oldestAccountYears: 2,
  enquiries6m: 3,
  hasLoans: false,
  loanTypes: [],
};

describe('credit coaching configuration', () => {
  it('exposes report input limits and a utilization guidance target', () => {
    expect(INPUT_LIMITS.score).toEqual({ min: 300, max: 900 });
    expect(INPUT_LIMITS.utilisationPct).toEqual({ min: 0, max: 100 });
    expect(RECOMMENDED_UTILISATION_PCT).toBe(30);
  });
});

describe('buildPlan', () => {
  it('prioritizes report-based actions and explains how to work through them', () => {
    const actions = buildPlan(BASE_INPUT);

    expect(actions.map((action) => action.id)).toEqual([
      'protect-payment-history',
      'lower-utilisation',
      'review-report',
      'pause-applications',
      'keep-oldest-account',
    ]);
    expect(actions.map((action) => action.priority)).toEqual([
      'high',
      'high',
      'medium',
      'medium',
      'ongoing',
    ]);
    expect(actions[0].reason).toContain('1 late payment');
    expect(actions[0].steps).toHaveLength(3);
    expect(actions[1].paydownPaise).toBe(7_000_000);
    expect(actions.every((action) => !('estimatedGain' in action))).toBe(true);
  });

  it('does not recommend card paydown when reported utilization is already at target', () => {
    const actions = buildPlan({
      ...BASE_INPUT,
      lateCount: 0,
      limitPaise: 0,
      utilisationPct: 30,
      enquiries6m: 0,
      oldestAccountYears: 5,
    });

    expect(actions.map((action) => action.id)).toEqual([
      'review-report',
      'protect-payment-history',
    ]);
    expect(actions.some((action) => action.id === 'lower-utilisation')).toBe(false);
  });

  it('rounds a suggested paydown up so it reaches the utilization target', () => {
    const actions = buildPlan({
      ...BASE_INPUT,
      limitPaise: 101,
      utilisationPct: 31,
    });

    expect(
      actions.find((action) => action.id === 'lower-utilisation').paydownPaise
    ).toBe(2);
  });

  it('tailors payment-history guidance to the reported loan types', () => {
    const actions = buildPlan({
      ...BASE_INPUT,
      hasLoans: true,
      loanTypes: ['personal', 'home'],
    });

    expect(actions[0].reason).toContain('Home loan, Personal loan');
    expect(actions[0].steps[0]).toContain('each reported loan');
  });
});

describe('buildScoreFactors', () => {
  it('explains report-based factors and labels loan presence as informational', () => {
    const factors = buildScoreFactors({
      ...BASE_INPUT,
      hasLoans: true,
      loanTypes: ['home'],
    });

    expect(factors.find((factor) => factor.id === 'payment-history').status).toBe(
      'attention'
    );
    expect(factors.find((factor) => factor.id === 'card-utilisation').detail).toContain(
      '65%'
    );
    expect(factors.find((factor) => factor.id === 'loans').detail).toContain(
      'does not determine your score'
    );
    expect(factors.find((factor) => factor.id === 'recent-enquiries')).toBeDefined();
  });
});

describe('assess', () => {
  it('returns an actionable plan without predicting score gains or loan savings', () => {
    const result = assess(BASE_INPUT);

    expect(result.plan[0].id).toBe('protect-payment-history');
    expect(result.projectedScore).toBeUndefined();
    expect(result.savings).toBeUndefined();
    expect(result.factors.length).toBeGreaterThan(0);
  });
});
