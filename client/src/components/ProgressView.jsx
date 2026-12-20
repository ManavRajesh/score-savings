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
const SCORE_GOAL_STORAGE_KEY = 'score_savings_score_goal_v1';
const SCORE_LIMITS = { min: 300, max: 900 };

function isValidScoreGoal(value) {
  return (
    Number.isInteger(value) &&
    value >= SCORE_LIMITS.min &&
    value <= SCORE_LIMITS.max
  );
}

export default function ProgressView({ onNavigateCoach }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [updatingActions, setUpdatingActions] = useState({});
  const [goalScore, setGoalScore] = useState(null);
  const [goalDraft, setGoalDraft] = useState('');
  const [goalError, setGoalError] = useState(null);

  useEffect(() => {
    try {
      const savedGoal = window.localStorage.getItem(SCORE_GOAL_STORAGE_KEY);
      if (savedGoal === null) {
        return;
      }

      const parsedGoal = Number(savedGoal);
      if (!isValidScoreGoal(parsedGoal)) {
        setGoalError('Your saved score goal is invalid. Enter a new goal.');
        return;
      }
      setGoalScore(parsedGoal);
      setGoalDraft(savedGoal);
    } catch {
      setGoalError('Could not read your saved goal from this browser.');
    }
  }, []);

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

  function handleGoalSave(event) {
    event.preventDefault();
    const parsedGoal = Number(goalDraft);
    if (!isValidScoreGoal(parsedGoal)) {
      setGoalError(`Enter a whole score between ${SCORE_LIMITS.min} and ${SCORE_LIMITS.max}.`);
      return;
    }

    try {
      window.localStorage.setItem(SCORE_GOAL_STORAGE_KEY, String(parsedGoal));
      setGoalScore(parsedGoal);
      setGoalError(null);
    } catch {
      setGoalError('Could not save your goal in this browser.');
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
  const previousPoint = points.length > 1 ? points[points.length - 2] : null;
  const recentScoreChange = previousPoint
    ? latestScore - previousPoint.score
    : null;
  const remainingActions = latestPlan.filter((action) => !action.completed);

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

      <section className="card" aria-label="Monthly progress report">
        <h2>Monthly progress report</h2>
        <p className="mut">
          This summary compares your two most recent saved reports; the time
          between reports may vary.
        </p>
        {previousPoint ? (
          <p className="report-change">
            Score change since {previousPoint.reportDate}:{' '}
            <strong>
              {recentScoreChange > 0 ? '+' : ''}
              {recentScoreChange} points
            </strong>
          </p>
        ) : (
          <p className="report-change">
            Save another report to see a report-to-report score change.
          </p>
        )}
        <p className="mut">
          Latest plan actions completed: {completedCount} of {latestPlan.length}.
        </p>
        {remainingActions.length > 0 ? (
          <ul className="remaining-actions">
            {remainingActions.map((action) => (
              <li key={action.id}>{action.title}</li>
            ))}
          </ul>
        ) : (
          <p className="mut">You have completed every action in the latest plan.</p>
        )}
      </section>

      <section className="card" aria-label="Score goal">
        <h2>Credit improvement goal</h2>
        <p className="mut">
          Set a target score from a future report. Your goal is saved in this
          browser and does not predict score changes.
        </p>
        <form className="goal-form" onSubmit={handleGoalSave}>
          <label htmlFor="goalScore">Target score</label>
          <input
            id="goalScore"
            type="number"
            min={SCORE_LIMITS.min}
            max={SCORE_LIMITS.max}
            step={1}
            value={goalDraft}
            onChange={(event) => {
              setGoalDraft(event.target.value);
              setGoalError(null);
            }}
          />
          <button type="submit" className="save-btn">
            Save goal
          </button>
        </form>
        {goalError && (
          <p className="field-error" role="alert">
            {goalError}
          </p>
        )}
        {goalScore !== null && (
          <p className="goal-status" role="status">
            {latestScore >= goalScore
              ? `Your latest entered score of ${latestScore} has reached your ${goalScore}-point goal.`
              : `${goalScore - latestScore} points from your ${goalScore}-point goal, based on your latest entered score.`}
          </p>
        )}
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
