import { useCallback, useEffect, useState } from 'react';
import { fetchProgress } from '../api/client.js';
import { track } from '../utils/analytics.js';
import { formatBps, formatINR } from '../utils/money.js';
import ScoreChart from './ScoreChart.jsx';

export default function ProgressView({ onNavigateCoach }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProgress = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchProgress({ signal });
      if (signal?.aborted) {
        return;
      }
      setData(res);
      setLoading(false);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        return;
      }
      setError(
        err?.message || 'Could not load your progress. Check the server and retry.'
      );
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    track('progress_viewed');
    const controller = new AbortController();
    loadProgress(controller.signal);
    return () => controller.abort();
  }, [loadProgress]);

  if (loading) {
    return (
      <section className="card" aria-busy="true">
        <p className="mut">Loading your score progress...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="card" role="alert">
        <div className="banner error">{error}</div>
        <div className="save-bar">
          <button
            type="button"
            className="save-btn"
            onClick={() => loadProgress()}
          >
            Retry loading progress
          </button>
        </div>
      </section>
    );
  }

  if (!data || data.count === 0) {
    return (
      <section className="card">
        <h2>No saved assessments yet</h2>
        <p className="mut">
          Calculate your score on the Coach tab and click &ldquo;Save to my
          progress&rdquo; each month to track score growth and loan savings.
        </p>
        <div className="save-bar">
          <button
            type="button"
            className="save-btn"
            onClick={onNavigateCoach}
          >
            Go to Coach
          </button>
        </div>
      </section>
    );
  }

  const {
    count,
    points,
    firstScore,
    latestScore,
    scoreDelta,
    cumulativeSavingMonthlyPaise,
    cumulativeSavingTotalPaise,
    firstRateBps,
    latestRateBps,
    nextAction,
  } = data;

  const deltaLabel =
    scoreDelta > 0
      ? `+${scoreDelta} pts since first assessment`
      : scoreDelta < 0
        ? `${scoreDelta} pts since first assessment`
        : 'Same score as first assessment';

  const actionTitle =
    nextAction?.paydownPaise > 0
      ? `${nextAction.title}: pay down about ${formatINR(nextAction.paydownPaise)}`
      : nextAction?.title;

  return (
    <div className="progress-stack">
      <section className="card" aria-label="Score over time and cumulative savings">
        <div className="progress-header">
          <div>
            <div className="mut">Cumulative rupee saving vs. first assessment</div>
            <div className="big">{formatINR(cumulativeSavingTotalPaise)}</div>
            <div className="mut">
              {count === 1
                ? '1 assessment saved. Save another next month to measure your savings progress.'
                : cumulativeSavingTotalPaise > 0
                  ? `${formatINR(cumulativeSavingMonthlyPaise)}/month saved (${formatBps(firstRateBps)} to ${formatBps(latestRateBps)})`
                  : 'Score changes have not crossed into a lower rate band yet.'}
            </div>
          </div>
          <div className="progress-stat">
            <span className="mut">Score change</span>
            <strong>
              {firstScore} → {latestScore}
            </strong>
            <span className="mut">{deltaLabel}</span>
          </div>
        </div>

        <ScoreChart points={points} />
      </section>

      {nextAction && (
        <section className="card" aria-label="Next action">
          <div className="row">
            <h2 style={{ margin: 0 }}>Next action</h2>
            <span className="gain">
              {nextAction.estimatedGain > 0
                ? `+${nextAction.estimatedGain} pts`
                : 'Protects score'}
            </span>
          </div>
          <p className="next-action-title">{actionTitle}</p>
          <p className="mut">{nextAction.timeframe}</p>
          <div className="save-bar">
            <button
              type="button"
              className="save-btn"
              onClick={onNavigateCoach}
            >
              Save a new assessment
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
