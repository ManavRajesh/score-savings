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
  loanTypes: [
    { value: 'home', label: 'Home loan' },
    { value: 'auto_two_wheeler', label: 'Auto and two-wheeler loan' },
    { value: 'personal', label: 'Personal loan' },
    {
      value: 'consumer_durable',
      label: 'Consumer durable loan (phone or appliance EMI)',
    },
    { value: 'education', label: 'Education loan' },
    { value: 'gold', label: 'Gold loan' },
    { value: 'loan_against_property', label: 'Loan against property' },
    { value: 'overdraft', label: 'Overdraft' },
    { value: 'business', label: 'Business loan' },
  ],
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

  it('shows a multi-select loan list only when the user has loans', async () => {
    render(<App />);

    fireEvent.change(await screen.findByLabelText('Do you currently have any loans?'), {
      target: { value: 'yes' },
    });

    const homeLoan = screen.getByRole('checkbox', { name: 'Home loan' });
    const personalLoan = screen.getByRole('checkbox', {
      name: 'Personal loan',
    });
    fireEvent.click(homeLoan);
    fireEvent.click(personalLoan);

    expect(homeLoan).toBeChecked();
    expect(personalLoan).toBeChecked();
    expect(screen.getByText('2 selected')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Do you currently have any loans?'), {
      target: { value: 'no' },
    });
    expect(screen.queryByRole('checkbox', { name: 'Home loan' })).toBeNull();
  });
});
