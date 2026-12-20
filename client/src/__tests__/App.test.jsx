import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';

const CONFIG = {
  inputLimits: {
    score: { min: 300, max: 900 },
    lateCount: { min: 0, max: 50 },
    limitPaise: { min: 0, max: 10_000_000_000 },
    utilisationPct: { min: 0, max: 100 },
    oldestAccountYears: { min: 0, max: 60 },
    enquiries6m: { min: 0, max: 100 },
  },
};

describe('App', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => CONFIG,
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('updates the used-limit percentage as the balance and total limit change', async () => {
    render(<App />);

    const totalLimit = await screen.findByLabelText(/Total credit-card limit/);
    const usedAmount = screen.getByLabelText(/Amount of card limit currently used/);

    fireEvent.change(totalLimit, { target: { value: '20000' } });
    fireEvent.change(usedAmount, { target: { value: '10000' } });
    expect(screen.getByText('50%')).toBeInTheDocument();

    fireEvent.change(totalLimit, { target: { value: '40000' } });
    expect(screen.getByText('25%')).toBeInTheDocument();
  });

  it('does not allow the used amount to exceed the total limit', async () => {
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Total credit-card limit/), {
      target: { value: '20000' },
    });
    fireEvent.change(screen.getByLabelText(/Amount of card limit currently used/), {
      target: { value: '25000' },
    });

    expect(
      screen.getByText('Amount used cannot exceed the total credit-card limit.')
    ).toBeInTheDocument();
  });
});
