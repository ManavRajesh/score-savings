import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchConfig, saveAssessment } from './api/client.js';
import ActionList from './components/ActionList.jsx';
import DebtPlanner from './components/DebtPlanner.jsx';
import EducationCenter from './components/EducationCenter.jsx';
import InputForm from './components/InputForm.jsx';
import ProgressView from './components/ProgressView.jsx';
import ScoreFactors from './components/ScoreFactors.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import { usePreview } from './hooks/usePreview.js';
import { track } from './utils/analytics.js';
import { formatINR, rupeesToPaise } from './utils/money.js';

function readRoute() {
  return window.location.pathname === '/progress' ? 'progress' : 'coach';
}

function todayAsInputDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function isValidReportDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value &&
    value <= todayAsInputDate()
  );
}

function buildInitialValues() {
  return {
    score: '',
    reportDate: '',
    lateCount: '',
    limitRupees: '',
    usedRupees: '',
    hasLoans: null,
    loanTypes: [],
    oldestAccountYears: '',
    enquiries6m: '',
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
      setValues((prev) => prev ?? buildInitialValues());
      setConfigLoading(false);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        return;
      }
      setConfigError(
        err?.message ||
          'Could not load assessment limits. Start the server and retry.'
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

  const { fieldErrors, payload, utilisationPct } = useMemo(() => {
    if (!config || !values) {
      return { fieldErrors: {}, payload: null, utilisationPct: null };
    }

    const errors = {};
    const { inputLimits } = config;
    const rawLimit = values.limitRupees === '' ? NaN : Number(values.limitRupees);
    const limitPaise = rupeesToPaise(rawLimit);
    const rawUsed = values.usedRupees === '' ? NaN : Number(values.usedRupees);
    const usedPaise = rupeesToPaise(rawUsed);

    const numericFields = [
      ['score', 'score'],
      ['lateCount', 'lateCount'],
      ['oldestAccountYears', 'oldestAccountYears'],
      ['enquiries6m', 'enquiries6m'],
    ];
    for (const [field, limitKey] of numericFields) {
      const value = values[field] === '' ? NaN : Number(values[field]);
      const limits = inputLimits[limitKey];
      if (
        !Number.isInteger(value) ||
        value < limits.min ||
        value > limits.max
      ) {
        errors[field] = `Enter a whole number between ${limits.min} and ${limits.max}.`;
      }
    }

    if (!isValidReportDate(values.reportDate)) {
      errors.reportDate = 'Enter a valid report date that is not in the future.';
    }

    if (typeof values.hasLoans !== 'boolean') {
      errors.hasLoans = 'Select whether you currently have any loans.';
    } else if (values.hasLoans && values.loanTypes.length === 0) {
      errors.loanTypes = 'Select at least one loan type.';
    }

    if (
      values.limitRupees === '' ||
      !Number.isFinite(rawLimit) ||
      limitPaise < inputLimits.limitPaise.min ||
      limitPaise > inputLimits.limitPaise.max
    ) {
      errors.limitRupees = `Enter a credit limit between ${formatINR(inputLimits.limitPaise.min)} and ${formatINR(inputLimits.limitPaise.max)}.`;
    }

    const usedMaxRupees = Math.floor(inputLimits.limitPaise.max / 100);
    if (
      !Number.isInteger(rawUsed) ||
      rawUsed < 0 ||
      rawUsed > usedMaxRupees
    ) {
      errors.usedRupees = `Enter a whole amount between ₹0 and ${formatINR(inputLimits.limitPaise.max)}.`;
    } else if (
      !errors.limitRupees &&
      usedPaise > limitPaise
    ) {
      errors.usedRupees = 'Amount used cannot exceed the total credit-card limit.';
    }

    const utilisationPct =
      Number.isInteger(rawUsed) &&
      rawUsed >= 0 &&
      rawUsed <= usedMaxRupees &&
      !errors.limitRupees
        ? limitPaise === 0
          ? 0
          : Math.round((usedPaise / limitPaise) * 100)
        : null;

    if (Object.keys(errors).length > 0) {
      return { fieldErrors: errors, payload: null, utilisationPct };
    }

    return {
      fieldErrors: {},
      utilisationPct,
      payload: {
        score: Number(values.score),
        reportDate: values.reportDate,
        lateCount: Number(values.lateCount),
        limitPaise,
        utilisationPct,
        oldestAccountYears: Number(values.oldestAccountYears),
        enquiries6m: Number(values.enquiries6m),
        hasLoans: values.hasLoans,
        loanTypes: [...values.loanTypes].sort(),
      },
    };
  }, [config, values]);

  const {
    data: latestPreviewData,
    loading: previewLoading,
    error: previewError,
  } = usePreview(payload, Boolean(config && payload));
  const previewData =
    latestPreviewData &&
    payload &&
    JSON.stringify(latestPreviewData.input) === JSON.stringify(payload)
      ? latestPreviewData
      : null;

  function handleFieldChange(name, nextValue) {
    if (!startedTrackedRef.current) {
      startedTrackedRef.current = true;
      track('assessment_started');
    }
    setValues((prev) => ({
      ...prev,
      [name]: nextValue,
      ...(name === 'hasLoans' && nextValue !== true ? { loanTypes: [] } : {}),
    }));
    setSaveResult(null);
    setSaveError(null);
  }

  async function handleSave() {
    if (!payload || saving) {
      return;
    }

    const payloadKey = JSON.stringify(payload);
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
      track('assessment_completed');
    } catch (err) {
      setSaveError(
        err?.message ||
          'Save failed. Check your connection and click "Save this plan" to retry.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main>
      <header className="topbar">
        <div>
          <h1>Your Credit Score Coach</h1>
          <p className="sub">
            Get practical next steps from your credit report, track what you do,
            and compare scores from reports you add over time.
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
              <p className="mut">Loading assessment limits...</p>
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
                utilisationPct={utilisationPct}
                loanTypes={config.loanTypes}
                onChange={handleFieldChange}
              />

              <section className="card" aria-live="polite">
                {previewError && (
                  <div className="banner error" role="alert">
                    {previewError}
                  </div>
                )}

                {payload && !previewData && !previewError && (
                  <p className="mut">
                    {previewLoading
                      ? 'Updating your action plan...'
                      : 'Preparing your action plan...'}
                  </p>
                )}

                {!payload && (
                  <p className="mut">
                    Enter valid report details to see your recommended actions.
                  </p>
                )}

                {previewData && payload && (
                  <div
                    className={
                      previewLoading ? 'results-panel dimmed' : 'results-panel'
                    }
                  >
                    <div className="score-summary">
                      <span className="mut">Score entered from your report</span>
                      <strong>{previewData.input.score}</strong>
                      <span className="mut">
                        Report dated {previewData.input.reportDate}
                      </span>
                    </div>

                    <ScoreFactors factors={previewData.factors ?? []} />

                    <ActionList
                      plan={previewData.plan}
                      onActionExpand={(actionId) =>
                        track('action_expanded', { actionId, expanded: true })
                      }
                    />

                    <DebtPlanner
                      paydownPaise={
                        previewData.plan.find(
                          (action) => action.id === 'lower-utilisation'
                        )?.paydownPaise ?? 0
                      }
                    />

                    <div className="save-bar">
                      <button
                        type="button"
                        className="save-btn"
                        disabled={saving || !payload}
                        onClick={handleSave}
                      >
                        {saving ? 'Saving...' : 'Save this plan'}
                      </button>

                      {saveResult && (
                        <div className="banner success" role="status">
                          Plan saved. Your entered score and report date are
                          recorded. Track actions in{' '}
                          <button
                            type="button"
                            className="inline-link"
                            onClick={() => navigate('progress')}
                          >
                            Progress
                          </button>
                          .
                        </div>
                      )}

                      {saveError && (
                        <div className="banner error" role="alert">
                          {saveError}
                        </div>
                      )}
                    </div>

                    <p className="note">
                      Recommendations use details you enter and are educational,
                      not a promise of a score change. Scores are manually
                      entered and are not verified with a credit bureau.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
          {!configLoading && !configError && config && <EducationCenter />}
        </>
      )}
    </main>
  );
}
