import { describe, expect, it } from 'vitest';
import { assess } from '../src/engine/assess.js';
import { BANDS, rateForScore } from '../src/engine/config.js';
import { emiPaise, roundPaise } from '../src/engine/emi.js';
import { buildPlan } from '../src/engine/plan.js';
import { projectSavings } from '../src/engine/savings.js';

describe('config rate bands', () => {
  it('exposes the 5 illustrative bands in descending score order', () => {
    expect(BANDS).toHaveLength(5);
    expect(BANDS.map((b) => b.rateBps)).toEqual([850, 875, 900, 975, 1050]);
  });

  it('maps band edges accurately', () => {
    expect(rateForScore(300)).toBe(1050);
    expect(rateForScore(649)).toBe(1050);
    expect(rateForScore(650)).toBe(975);
    expect(rateForScore(699)).toBe(975);
    expect(rateForScore(700)).toBe(900);
    expect(rateForScore(749)).toBe(900);
    expect(rateForScore(750)).toBe(875);
    expect(rateForScore(799)).toBe(875);
    expect(rateForScore(800)).toBe(850);
    expect(rateForScore(900)).toBe(850);
  });
});

describe('emiPaise', () => {
  it('rounds to nearest integer paisa via roundPaise', () => {
    expect(roundPaise(100.4)).toBe(100);
    expect(roundPaise(100.5)).toBe(101);
  });

  it('computes 50 lakh, 9% (900 bps), 20 years within 1 rupee of 44,986', () => {
    const fiftyLakhPaise = 50_00_000 * 100;
    const emi = emiPaise(fiftyLakhPaise, 900, 20);
    expect(Number.isInteger(emi)).toBe(true);
    expect(Math.abs(emi - 44_986 * 100)).toBeLessThanOrEqual(100);
  });

  it('computes 50 lakh, 8.5% (850 bps), 20 years within 1 rupee of 43,391', () => {
    const fiftyLakhPaise = 50_00_000 * 100;
    const emi = emiPaise(fiftyLakhPaise, 850, 20);
    expect(Number.isInteger(emi)).toBe(true);
    expect(Math.abs(emi - 43_391 * 100)).toBeLessThanOrEqual(100);
  });

  it('handles 0% annual rate safely without division by zero', () => {
    const emi = emiPaise(12_00_000 * 100, 0, 10);
    expect(emi).toBe(10_000 * 100);
  });
});

describe('buildPlan', () => {
  it('returns actions sorted by estimatedGain descending', () => {
    const actions = buildPlan({
      score: 690,
      lateCount: 1,
      limitPaise: 2_00_000 * 100,
      utilisationPct: 65,
      oldestAccountYears: 2,
      enquiries6m: 3,
    });

    const gains = actions.map((a) => a.estimatedGain);
    expect(gains).toEqual([32, 25, 4, 0, 0]);
    for (let i = 1; i < gains.length; i += 1) {
      expect(gains[i - 1]).toBeGreaterThanOrEqual(gains[i]);
    }
  });

  it('skips the utilisation action when limitPaise is 0', () => {
    const actions = buildPlan({
      score: 690,
      lateCount: 1,
      limitPaise: 0,
      utilisationPct: 80,
      oldestAccountYears: 5,
      enquiries6m: 0,
    });

    expect(actions.find((a) => a.id === 'lower-utilisation')).toBeUndefined();
    expect(actions.map((a) => a.id)).toEqual(['clear-overdue', 'dispute-errors']);
  });

  it('caps lateCount gain at 3 late payments even when lateCount is 5', () => {
    const atThree = buildPlan({
      score: 650,
      lateCount: 3,
      limitPaise: 0,
      utilisationPct: 0,
      oldestAccountYears: 5,
      enquiries6m: 0,
    });
    const atFive = buildPlan({
      score: 650,
      lateCount: 5,
      limitPaise: 0,
      utilisationPct: 0,
      oldestAccountYears: 5,
      enquiries6m: 0,
    });

    expect(atThree[0].estimatedGain).toBe(45);
    expect(atFive[0].estimatedGain).toBe(45);
  });
});

describe('assess & projectSavings', () => {
  it('matches reference HTML defaults and outputs', () => {
    const result = assess({
      score: 690,
      lateCount: 1,
      limitPaise: 2_00_000 * 100,
      utilisationPct: 65,
      oldestAccountYears: 2,
      enquiries6m: 3,
      loanPaise: 50_00_000 * 100,
      tenureYears: 20,
    });

    expect(result.plan.map((a) => a.estimatedGain)).toEqual([32, 25, 4, 0, 0]);
    expect(result.totalGain).toBe(61);
    expect(result.projectedScore).toBe(751);
    expect(result.cappedAt900).toBe(false);
    expect(result.alreadyInTopBand).toBe(false);

    const utilAction = result.plan.find((a) => a.id === 'lower-utilisation');
    expect(utilAction?.paydownPaise).toBe(70_000 * 100);

    expect(result.savings.currentRateBps).toBe(975);
    expect(result.savings.projectedRateBps).toBe(875);

    // Reference HTML computes 47425.84 - 44185.54 = 3240.31/mo;
    // engine rounds each EMI once to integer paise (4742584 - 4418554 = 324030 paise/mo).
    expect(result.savings.savingMonthlyPaise).toBe(324_030);
    expect(result.savings.savingTotalPaise).toBe(324_030 * 240);
    expect(Math.round(result.savings.savingMonthlyPaise / 100)).toBe(3240);
  });

  it('caps projectedScore at 900 and sets cappedAt900 when raw gain exceeds 900', () => {
    const result = assess({
      score: 880,
      lateCount: 1,
      limitPaise: 1_00_000 * 100,
      utilisationPct: 50,
      oldestAccountYears: 5,
      enquiries6m: 0,
      loanPaise: 50_00_000 * 100,
      tenureYears: 20,
    });

    // +25 (late payment) + +18 (utilisation 50% -> 30%) = 43 (> 20)
    expect(result.totalGain).toBe(43);
    expect(result.totalGain).toBeGreaterThan(20);
    expect(result.projectedScore).toBe(900);
    expect(result.cappedAt900).toBe(true);
  });

  it('flags alreadyInTopBand and returns 0 savings for score >= 800', () => {
    const result = assess({
      score: 800,
      lateCount: 1,
      limitPaise: 2_00_000 * 100,
      utilisationPct: 60,
      oldestAccountYears: 1,
      enquiries6m: 4,
      loanPaise: 50_00_000 * 100,
      tenureYears: 20,
    });

    expect(result.alreadyInTopBand).toBe(true);
    expect(result.savings.currentRateBps).toBe(850);
    expect(result.savings.projectedRateBps).toBe(850);
    expect(result.savings.savingMonthlyPaise).toBe(0);
    expect(result.savings.savingTotalPaise).toBe(0);
  });

  it('always sets savingTotalPaise equal to savingMonthlyPaise * months', () => {
    for (const tenureYears of [5, 12, 20, 30]) {
      const savings = projectSavings({
        score: 650,
        projectedScore: 760,
        loanPaise: 75_00_000 * 100,
        tenureYears,
      });
      expect(savings.savingTotalPaise).toBe(
        savings.savingMonthlyPaise * tenureYears * 12
      );
    }
  });
});
