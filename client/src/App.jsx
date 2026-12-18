import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchConfig, saveAssessment } from './api/client.js';
import ActionList from './components/ActionList.jsx';
import InputForm from './components/InputForm.jsx';
import ProgressView from './components/ProgressView.jsx';
import RateBands from './components/RateBands.jsx';
import SavingsCard from './components/SavingsCard.jsx';
import ScoreGauge from './components/ScoreGauge.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import { usePreview } from './hooks/usePreview.js';
import { track } from './utils/analytics.js';
import { formatINR, rupeesToPaise } from './utils/money.js';

function readRoute() {
  return window.location.pathname === '/progress' ? 'progress' : 'coach';
}

function buildInitialValues(config) {
  const { inputLimits, tenureRange } = config;
  const clamp = (val, min, max) => Math.min(max, Math.max(min, val));

  return {
    score: clamp(690, inputLimits.score.min, inputLimits.score.max),
    lateCount: clamp(1, inputLimits.lateCount.min, inputLimits.lateCount.max),
    limitRupees: String(
      clamp(200000, Math.ceil(inputLimits.limitPaise.min / 100), Math.floor(inputLimits.limitPaise.max / 100))
    ),
    utilisationPct: clamp(65, inputLimits.utilisationPct.min, inputLimits.utilisationPct.max),
    oldestAccountYears: clamp(2, inputLimits.oldestAccountYears.min, inputLimits.oldestAccountYears.max),
    enquiries6m: clamp(3, inputLimits.enquiries6m.min, inputLimits.enquiries6m.max),
    loanRupees: String(
      clamp(5000000, Math.ceil(inputLimits.loanPaise.min / 100), Math.floor(inputLimits.loanPaise.max / 100))
    ),
    tenureYears: tenureRange.default,
  };
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState(null);
  const [values, setValues] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const pendingSaveRef = useRef(null);
  const startedTrackedRef = useRef(false);

  const loadConfig = useCallback(async (signal) => {
    setConfigLoading(true);
    setConfigError(null);
    try {
      const loaded = await fetchConfig({ signal });
      if (signal?.aborted) {
        return;
      }
      setConfig(loaded);
      setValues((prev) => prev ?? buildInitialValues(loaded));
      setConfigLoading(false);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        return;
      }
      setConfigError(
        err?.message ||
          'Could not load calculator configuration. Start the server and retry.'
      );
      setConfigLoading(false);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(readRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(nextRoute) {
    const path = nextRoute === 'progress' ? '/progress' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setRoute(nextRoute);
  }

  useEffect(() => {
    const controller = new AbortController();
    loadConfig(controller.signal);
    return () => controller.abort();
  }, [loadConfig]);

  const { fieldErrors, payload } = useMemo(() => {
    if (!config || !values) {
      return { fieldErrors: {}, payload: null };
    }

    const errors = {};
    const { inputLimits } = config;

    const rawLimit = values.limitRupees === '' ? NaN : Number(values.limitRupees);
    const limitPaise = rupeesToPaise(rawLimit);
    if (
      values.limitRupees === '' ||
      !Number.isFinite(rawLimit) ||
      limitPaise < inputLimits.limitPaise.min ||
      limitPaise > inputLimits.limitPaise.max
    ) {
      errors.limitRupees = `Enter a credit limit between ${formatINR(inputLimits.limitPaise.min)} and ${formatINR(inputLimits.limitPaise.max)}.`;
    }

    const rawLoan = values.loanRupees === '' ? NaN : Number(values.loanRupees);
    const loanPaise = rupeesToPaise(rawLoan);
    if (
      values.loanRupees === '' ||
      !Number.isFinite(rawLoan) ||
      loanPaise < inputLimits.loanPaise.min ||
      loanPaise > inputLimits.loanPaise.max
    ) {
      errors.loanRupees = `Enter a loan amount between ${formatINR(inputLimits.loanPaise.min)} and ${formatINR(inputLimits.loanPaise.max)}.`;
    }

    if (Object.keys(errors).length > 0) {
      return { fieldErrors: errors, payload: null };
    }

    return {
      fieldErrors: {},
      payload: {
        score: values.score,
        lateCount: values.lateCount,
        limitPaise,
        utilisationPct: values.utilisationPct,
        oldestAccountYears: values.oldestAccountYears,
        enquiries6m: values.enquiries6m,
        loanPaise,
        tenureYears: values.tenureYears,
      },
    };
  }, [config, values]);

  const {
    data: previewData,
    loading: previewLoading,
    error: previewError,
  } = usePreview(payload, Boolean(config && payload));

  function handleFieldChange(name, nextValue) {
    if (!startedTrackedRef.current) {
      startedTrackedRef.current = true;
      track('assessment_started');
    }
    setValues((prev) => ({ ...prev, [name]: nextValue }));
    setSaveResult(null);
    setSaveError(null);
  }

  async function handleSave() {
    if (!payload || saving) {
      return;
    }

    const payloadKey = JSON.stringify(payload);
    // Reuse the same Idempotency-Key if retrying after a failed save for identical inputs.
    if (pendingSaveRef.current?.payloadKey !== payloadKey) {
      pendingSaveRef.current = {
        payloadKey,
        key: crypto.randomUUID(),
      };
    }

    setSaving(true);
    setSaveError(null);
    setSaveResult(null);

    try {
      const saved = await saveAssessment(payload, {
        idempotencyKey: pendingSaveRef.current.key,
      });
      pendingSaveRef.current = null;
      setSaveResult(saved);
      track('assessment_completed', {
        hasSavings: saved.savings.savingTotalPaise > 0,
      });
    } catch (err) {
      setSaveError(
        err?.message ||
          'Save failed. Check your connection and click "Save to my progress" to retry.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main>
      <header className="topbar">
        <div>
          <h1>Better score, cheaper home loan</h1>
          <p className="sub">
            Enter what is on your credit report. You get the fastest ways to raise
            your score, and what that is worth in rupees on a home loan.
          </p>
        </div>
        <div className="topbar-controls">
          <nav className="nav-tabs" aria-label="Primary">
            <button
              type="button"
              aria-current={route === 'coach' ? 'page' : undefined}
              onClick={() => navigate('coach')}
            >
              Coach
            </button>
            <button
              type="button"
              aria-current={route === 'progress' ? 'page' : undefined}
              onClick={() => navigate('progress')}
            >
              Progress
            </button>
          </nav>
          <ThemeToggle />
        </div>
      </header>

      {route === 'progress' ? (
        <ProgressView onNavigateCoach={() => navigate('coach')} />
      ) : (
        <>
          {configLoading && (
            <section className="card" aria-busy="true">
              <p className="mut">Loading rate bands and input limits...</p>
            </section>
          )}

          {!configLoading && configError && (
            <section className="card" role="alert">
              <div className="banner error">{configError}</div>
              <div className="save-bar">
                <button
                  type="button"
                  className="save-btn"
                  onClick={() => loadConfig()}
                >
                  Retry loading configuration
                </button>
              </div>
            </section>
          )}

          {!configLoading && config && values && (
            <div className="grid">
              <InputForm
                values={values}
                config={config}
                fieldErrors={fieldErrors}
                onChange={handleFieldChange}
              />

              <section className="card" aria-live="polite">
                {previewError && (
                  <div className="banner error" role="alert">
                    {previewError}
                  </div>
                )}

                {!previewData && previewLoading && (
                  <p className="mut">Calculating your score projection...</p>
                )}

                {!previewData && !previewLoading && !previewError && (
                  <p className="mut">
                    Enter valid credit limit and loan values to preview your score
                    plan and loan savings.
                  </p>
                )}

                {previewData && (
                  <div
                    className={
                      previewLoading ? 'results-panel dimmed' : 'results-panel'
                    }
                  >
                    <div className="hero">
                      <ScoreGauge
                        currentScore={previewData.input.score}
                        projectedScore={previewData.projectedScore}
                        cappedAt900={previewData.cappedAt900}
                        minScore={config.inputLimits.score.min}
                        maxScore={config.inputLimits.score.max}
                      />
                      <SavingsCard
                        savings={previewData.savings}
                        alreadyInTopBand={previewData.alreadyInTopBand}
                      />
                    </div>

                    <ActionList
                      plan={previewData.plan}
                      onActionExpand={(actionId) =>
                        track('action_expanded', { actionId, expanded: true })
                      }
                    />

                    <RateBands
                      bands={config.bands}
                      currentRateBps={previewData.savings.currentRateBps}
                      projectedRateBps={previewData.savings.projectedRateBps}
                    />

                    <div className="save-bar">
                      <button
                        type="button"
                        className="save-btn"
                        disabled={saving || !payload}
                        onClick={handleSave}
                      >
                        {saving ? 'Saving...' : 'Save to my progress'}
                      </button>

                      {saveResult && (
                        <div className="banner success" role="status">
                          Saved to your progress. Projected score{' '}
                          {saveResult.projectedScore} recorded.{' '}
                          <button
                            type="button"
                            className="inline-link"
                            onClick={() => navigate('progress')}
                          >
                            View progress
                          </button>
                        </div>
                      )}

                      {saveError && (
                        <div className="banner error" role="alert">
                          {saveError}
                        </div>
                      )}
                    </div>

                    <p className="note">
                      Estimates only. Score gains are rule-of-thumb figures and rate
                      bands are illustrative, not lender quotes. Real scores depend on
                      each bureau’s model. You can get a free full report from each
                      bureau once a year.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}
