import { describe, expect, it } from 'vitest';
import { assessmentInputSchema } from '../src/routes/assessments.js';

const VALID_INPUT = {
  score: 700,
  reportDate: new Date().toISOString().slice(0, 10),
  lateCount: 0,
  limitPaise: 0,
  utilisationPct: 0,
  oldestAccountYears: 0,
  enquiries6m: 0,
  hasLoans: false,
  loanTypes: [],
};

describe('assessmentInputSchema', () => {
  it('accepts dated, user-entered credit-report details', () => {
    expect(assessmentInputSchema.parse(VALID_INPUT)).toEqual(VALID_INPUT);
  });

  it.each(['2026-02-30', 'not-a-date'])(
    'rejects invalid report date %s',
    (reportDate) => {
      expect(() =>
        assessmentInputSchema.parse({ ...VALID_INPUT, reportDate })
      ).toThrow();
    }
  );

  it('rejects future report dates and deprecated loan projection fields', () => {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const futureDate = tomorrow.toISOString().slice(0, 10);

    expect(() =>
      assessmentInputSchema.parse({ ...VALID_INPUT, reportDate: futureDate })
    ).toThrow();
    expect(() =>
      assessmentInputSchema.parse({ ...VALID_INPUT, loanPaise: 500_000_000 })
    ).toThrow();
  });

  it('requires at least one selected loan type when hasLoans is true', () => {
    expect(() =>
      assessmentInputSchema.parse({
        ...VALID_INPUT,
        hasLoans: true,
        loanTypes: [],
      })
    ).toThrow();
    expect(
      assessmentInputSchema.parse({
        ...VALID_INPUT,
        hasLoans: true,
        loanTypes: ['home', 'personal'],
      }).loanTypes
    ).toEqual(['home', 'personal']);
  });

  it('rejects loan types when hasLoans is false and rejects unknown loan types', () => {
    expect(() =>
      assessmentInputSchema.parse({
        ...VALID_INPUT,
        loanTypes: ['home'],
      })
    ).toThrow();
    expect(() =>
      assessmentInputSchema.parse({
        ...VALID_INPUT,
        hasLoans: true,
        loanTypes: ['unknown'],
      })
    ).toThrow();
  });
});
