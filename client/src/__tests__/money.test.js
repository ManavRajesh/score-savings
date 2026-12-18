import { describe, expect, it } from 'vitest';
import { formatBps, formatINR, rupeesToPaise } from '../utils/money.js';

describe('money helpers', () => {
  it('converts rupees to integer paise with Math.round(rupees * 100)', () => {
    expect(rupeesToPaise(0)).toBe(0);
    expect(rupeesToPaise(999)).toBe(99900);
    expect(rupeesToPaise(100000)).toBe(10000000);
    expect(rupeesToPaise(12345678)).toBe(1234567800);
    expect(rupeesToPaise(123.456)).toBe(12346);
    expect(rupeesToPaise(123.454)).toBe(12345);
  });

  it('formats paise using Indian numbering (en-IN INR)', () => {
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(99900)).toBe('₹999');
    expect(formatINR(10000000)).toBe('₹1,00,000');
    expect(formatINR(1234567800)).toBe('₹1,23,45,678');
  });

  it('formats basis points cleanly', () => {
    expect(formatBps(850)).toBe('8.5%');
    expect(formatBps(875)).toBe('8.75%');
    expect(formatBps(900)).toBe('9%');
  });
});
