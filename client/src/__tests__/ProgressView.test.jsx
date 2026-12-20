import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProgressView from '../components/ProgressView.jsx';

const EMPTY_PROGRESS = {
  count: 0,
  points: [],
  firstScore: null,
  latestScore: null,
  scoreDelta: 0,
  latestAssessmentId: null,
  latestPlan: [],
  nextAction: null,
};

const PROGRESS = {
  count: 2,
  points: [
    { id: 'a1', reportDate: '2026-10-01', score: 690 },
    { id: 'a2', reportDate: '2026-11-01', score: 712 },
  ],
  firstScore: 690,
  latestScore: 712,
  scoreDelta: 22,
  latestAssessmentId: 'assessment-2',
  latestPlan: [
    {
      id: 'lower-utilisation',
      title: 'Reduce credit-card balances',
      priority: 'high',
      reason: 'Your reported utilization is 65%.',
      steps: ['Pay down a balance before the next statement.'],
      timeframe: 'Before the next statement, if affordable.',
      paydownPaise: 7000000,
      completed: false,
    },
  ],
  nextAction: {
    id: 'lower-utilisation',
    title: 'Reduce credit-card balances',
    priority: 'high',
    completed: false,
  },
};

describe('ProgressView', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    window.localStorage.removeItem('score_savings_score_goal_v1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders an empty state when no reports are saved', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => EMPTY_PROGRESS,
    });

    render(<ProgressView onNavigateCoach={vi.fn()} />);

    expect(await screen.findByText('No score reports saved yet')).toBeInTheDocument();
  });

  it('shows user-entered score history and persists checklist completion', async () => {
    fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => PROGRESS,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'lower-utilisation', completed: true }),
      });

    render(<ProgressView onNavigateCoach={vi.fn()} />);

    expect(await screen.findByText('690 → 712')).toBeInTheDocument();
    expect(screen.getByText('Not independently verified')).toBeInTheDocument();
    expect(screen.getByText('Monthly progress report')).toBeInTheDocument();
    expect(screen.getByText('+22 points')).toBeInTheDocument();
    expect(screen.getByText('Reduce credit-card balances')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Credit score line chart across 2 saved assessments',
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/₹70,000/)).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', {
      name: 'Mark Reduce credit-card balances complete',
    });
    fireEvent.click(checkbox);

    await waitFor(() => expect(checkbox).toBeChecked());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toContain(
      '/v1/assessments/assessment-2/actions/lower-utilisation'
    );
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      completed: true,
    });
  });

  it('saves and tracks a score goal in this browser', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => PROGRESS,
    });

    render(<ProgressView onNavigateCoach={vi.fn()} />);

    const goalInput = await screen.findByLabelText('Target score');
    fireEvent.change(goalInput, { target: { value: '750' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '38 points from your 750-point goal'
    );
    expect(window.localStorage.getItem('score_savings_score_goal_v1')).toBe('750');
  });
});
