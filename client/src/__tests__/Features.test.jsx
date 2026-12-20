import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DebtPlanner from '../components/DebtPlanner.jsx';
import EducationCenter from '../components/EducationCenter.jsx';
import ScoreFactors from '../components/ScoreFactors.jsx';

describe('new coaching features', () => {
  it('shows factors from the entered report details', () => {
    render(
      <ScoreFactors
        factors={[
          {
            id: 'payment-history',
            title: 'Payment history',
            status: 'attention',
            detail: 'You entered one late payment.',
          },
        ]}
      />
    );

    expect(screen.getByText('Payment history')).toBeInTheDocument();
    expect(screen.getByText('You entered one late payment.')).toBeInTheDocument();
    expect(screen.getByText('Review')).toBeInTheDocument();
  });

  it('calculates a card paydown amount over a selected number of months', () => {
    render(<DebtPlanner paydownPaise={7_000_000} />);

    expect(screen.getByText(/Approximate monthly paydown: ₹23,334/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/how many months/), {
      target: { value: '6' },
    });
    expect(screen.getByText(/Approximate monthly paydown: ₹11,667/)).toBeInTheDocument();
    expect(screen.getByText(/excludes interest/)).toBeInTheDocument();
  });

  it('provides expandable credit education topics', () => {
    render(<EducationCenter />);

    expect(screen.getByText('Credit education centre')).toBeInTheDocument();
    expect(screen.getByText('Pay on time')).toBeInTheDocument();
    expect(
      screen.getByText(/Having a loan alone does not guarantee a score increase or decrease/)
    ).toBeInTheDocument();
  });
});
