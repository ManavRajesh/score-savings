import { useCallback, useEffect, useState } from 'react';
import {
  fetchProgress,
  updateAssessmentAction,
} from '../api/client.js';
import { track } from '../utils/analytics.js';
import { formatINR } from '../utils/money.js';
import ScoreChart from './ScoreChart.jsx';

const PRIORITY_LABELS = {
  high: 'Address first',
  medium: 'Review',
  ongoing: 'Keep up',
};

export default function ProgressView({ onNavigateCoach }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [updatingActions, setUpdatingActions] = useState({});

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

  async function handleActionToggle(action, completed) {
    if (!data?.latestAssessmentId || updatingActions[action.id]) {
      return;
    }

    setActionError(null);
    setUpdatingActions((current) => ({ ...current, [action.id]: true }));
    try {
      const result = await updateAssessmentAction(
        data.latestAssessmentId,
        action.id,
        completed
      );
      setData((current) => {
        const latestPlan = current.latestPlan.map((item) =>
          item.id === result.id ? { ...item, completed: result.completed } : item
        );
        return {
          ...current,
          latestPlan,
          nextAction: latestPlan.find((item) => !item.completed) ?? null,
        };
      });
    } catch (err) {
      setActionError(
        err?.message || 'Could not update this action. Please try again.'
      );
    } finally {
      setUpdatingActions((current) => ({ ...current, [action.id]: false }));
    }
  }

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
        <h2>No score reports saved yet</h2>
        <p className="mut">
          Enter the score and date shown on your credit report, save your first
          plan, and add later reports to compare your actual reported scores.
        </p>
        <div className="save-bar">
          <button
            type="button"
            className="save-btn"
            onClick={onNavigateCoach}
          >
            Create your first plan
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
    latestPlan,
  } = data;

  const deltaLabel =
    scoreDelta > 0
      ? `+${scoreDelta} points since your first saved report`
      : scoreDelta < 0
        ? `${scoreDelta} points since your first saved report`
        : 'No difference from your first saved report';

  const completedCount = latestPlan.filter((action) => action.completed).length;

  return (
    <div className="progress-stack">
      <section className="card" aria-label="Scores entered from credit reports">
        <div className="progress-header">
          <div>
            <div className="mut">Scores entered from your reports</div>
            <div className="big">
              {firstScore} → {latestScore}
            </div>
            <div className="mut">
              {count} {count === 1 ? 'report' : 'reports'} saved · {deltaLabel}
            </div>
          </div>
          <div className="progress-stat">
            <span className="mut">Latest score entered</span>
            <strong>{latestScore}</strong>
            <span className="mut">Not independently verified</span>
          </div>
        </div>
        <ScoreChart points={points} />
        <p className="note">
          This timeline reflects scores and report dates entered by you. It does
          not estimate future scores or confirm bureau records.
        </p>
      </section>

      <section className="card" aria-label="Latest saved action plan">
        <div className="row">
          <h2 style={{ margin: 0 }}>Your action checklist</h2>
          <span className="mut">
            {completedCount} of {latestPlan.length} complete
          </span>
        </div>
        <p className="mut">
          Mark steps complete as you work through your latest saved plan.
        </p>

        {actionError && (
          <div className="banner error" role="alert">
            {actionError}
          </div>
        )}

        {latestPlan.length === 0 ? (
          <p className="mut">
            No open recommendations from the latest report details.
          </p>
        ) : (
          latestPlan.map((action) => {
            const title =
              action.paydownPaise > 0
                ? `${action.title} (about ${formatINR(action.paydownPaise)})`
                : action.title;
            return (
              <div className="act progress-action" key={action.id}>
                <div className="row">
                  <strong className={action.completed ? 'completed-action' : ''}>
                    {title}
                  </strong>
                  <span className={`priority priority-${action.priority}`}>
                    {PRIORITY_LABELS[action.priority]}
                  </span>
                </div>
                <p className="mut">{action.reason}</p>
                <ol>
                  {action.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <span className="when">{action.timeframe}</span>
                <label className="action-check">
                  <input
                    type="checkbox"
                    aria-label={`Mark ${action.title} complete`}
                    checked={action.completed}
                    disabled={Boolean(updatingActions[action.id])}
                    onChange={(event) =>
                      handleActionToggle(action, event.target.checked)
                    }
                  />
                  Mark as complete
                </label>
              </div>
            );
          })
        )}

        <div className="save-bar">
          <button
            type="button"
            className="save-btn"
            onClick={onNavigateCoach}
          >
            Add an updated report
          </button>
        </div>
      </section>
    </div>
  );
}
