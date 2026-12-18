import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProgressView from '../components/ProgressView.jsx';

describe('ProgressView', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders an empty state when no assessments are saved', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        count: 0,
        points: [],
        firstScore: null,
        latestScore: null,
        scoreDelta: 0,
        cumulativeSavingMonthlyPaise: 0,
        cumulativeSavingTotalPaise: 0,
        firstRateBps: null,
        latestRateBps: null,
        nextAction: null,
      }),
    });

    render(<ProgressView onNavigateCoach={vi.fn()} />);

    expect(
      await screen.findByText('No saved assessments yet')
    ).toBeInTheDocument();
  });

  it('renders score line chart, cumulative rupee saving, and next action card', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        count: 2,
        points: [
          {
            id: 'a1',
            createdAt: '2026-11-01T10:00:00.000Z',
            score: 690,
            projectedScore: 751,
            currentRateBps: 975,
          },
          {
            id: 'a2',
            createdAt: '2026-12-01T10:00:00.000Z',
            score: 751,
            projectedScore: 755,
            currentRateBps: 875,
          },
        ],
        firstScore: 690,
        latestScore: 751,
        scoreDelta: 61,
        cumulativeSavingMonthlyPaise: 324030,
        cumulativeSavingTotalPaise: 77767200,
        firstRateBps: 975,
        latestRateBps: 875,
        nextAction: {
          id: 'pause-enquiries',
          title: 'Stop applying for new loans or cards',
          estimatedGain: 4,
          timeframe: 'Next 6 months. Each application leaves a hard enquiry.',
        },
      }),
    });

    render(<ProgressView onNavigateCoach={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('₹7,77,672')).toBeInTheDocument();
    });

    expect(
      screen.getByRole('img', {
        name: 'Credit score line chart across 2 saved assessments',
      })
    ).toBeInTheDocument();
    expect(screen.getByText('690 → 751')).toBeInTheDocument();
    expect(screen.getByText('Next action')).toBeInTheDocument();
    expect(
      screen.getByText('Stop applying for new loans or cards')
    ).toBeInTheDocument();
    expect(screen.getByText('+4 pts')).toBeInTheDocument();
  });
});
