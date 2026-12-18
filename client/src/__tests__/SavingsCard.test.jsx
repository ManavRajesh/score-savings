import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SavingsCard from '../components/SavingsCard.jsx';

describe('SavingsCard', () => {
  it('renders formatted total and monthly savings for a rate drop', () => {
    render(
      <SavingsCard
        alreadyInTopBand={false}
        savings={{
          currentRateBps: 975,
          projectedRateBps: 875,
          savingMonthlyPaise: 324030,
          savingTotalPaise: 77767200,
        }}
      />
    );

    expect(screen.getByText('Possible saving on your home loan')).toBeInTheDocument();
    expect(screen.getByText('₹7,77,672')).toBeInTheDocument();
    expect(
      screen.getByText(
        'About ₹3,240 less every month, as the rate moves from 9.75% to 8.75%.'
      )
    ).toBeInTheDocument();
  });

  it('shows friendly top-band copy when alreadyInTopBand is true', () => {
    render(
      <SavingsCard
        alreadyInTopBand={true}
        savings={{
          currentRateBps: 850,
          projectedRateBps: 850,
          savingMonthlyPaise: 0,
          savingTotalPaise: 0,
        }}
      />
    );

    expect(screen.getByText('Top rate unlocked')).toBeInTheDocument();
    expect(
      screen.getByText('You are already in the best rate band (8.5%).')
    ).toBeInTheDocument();
  });
});
