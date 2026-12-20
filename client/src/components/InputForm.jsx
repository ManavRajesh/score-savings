import { formatINR, rupeesToPaise } from '../utils/money.js';

function todayAsInputDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function InputForm({
  values,
  config,
  fieldErrors,
  utilisationPct,
  loanTypes,
  onChange,
}) {
  const { inputLimits } = config;
  const maxLimitRupees = Math.floor(inputLimits.limitPaise.max / 100);
  const maxUsedRupees =
    values.limitRupees === ''
      ? maxLimitRupees
      : Math.min(maxLimitRupees, Math.max(0, Number(values.limitRupees) || 0));

  function toggleLoanType(type, checked) {
    const selected = new Set(values.loanTypes);
    if (checked) {
      selected.add(type);
    } else {
      selected.delete(type);
    }
    onChange(
      'loanTypes',
      loanTypes.filter(({ value }) => selected.has(value)).map(({ value }) => value)
    );
  }

  return (
    <section className="card" aria-label="Your credit report details">
      <p className="mut">
        Enter details from your latest credit report. The app does not fetch or
        verify bureau data.
      </p>

      <div className="field">
        <label htmlFor="score">Score shown on your report</label>
        <input
          id="score"
          type="number"
          min={inputLimits.score.min}
          max={inputLimits.score.max}
          step={1}
          value={values.score}
          onChange={(e) => onChange('score', e.target.value)}
        />
        {fieldErrors.score && (
          <p className="field-error" role="alert">
            {fieldErrors.score}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="reportDate">Date on the credit report</label>
        <input
          id="reportDate"
          type="date"
          max={todayAsInputDate()}
          value={values.reportDate}
          onChange={(e) => onChange('reportDate', e.target.value)}
        />
        {fieldErrors.reportDate && (
          <p className="field-error" role="alert">
            {fieldErrors.reportDate}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="lateCount">Late payments in the last 12 months</label>
        <input
          id="lateCount"
          type="number"
          min={inputLimits.lateCount.min}
          max={inputLimits.lateCount.max}
          step={1}
          value={values.lateCount}
          onChange={(e) => onChange('lateCount', e.target.value)}
        />
        {fieldErrors.lateCount && (
          <p className="field-error" role="alert">
            {fieldErrors.lateCount}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="hasLoans">Do you currently have any loans?</label>
        <select
          id="hasLoans"
          value={values.hasLoans === null ? '' : values.hasLoans ? 'yes' : 'no'}
          onChange={(e) =>
            onChange(
              'hasLoans',
              e.target.value === '' ? null : e.target.value === 'yes'
            )
          }
        >
          <option value="">Select an option</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
        {fieldErrors.hasLoans && (
          <p className="field-error" role="alert">
            {fieldErrors.hasLoans}
          </p>
        )}
      </div>

      {values.hasLoans && (
        <div className="field">
          <fieldset className="loan-types-fieldset">
            <legend>Which loan types do you currently have?</legend>
            <details className="loan-type-picker">
              <summary>
                {values.loanTypes.length > 0
                  ? `${values.loanTypes.length} selected`
                  : 'Choose all that apply'}
              </summary>
              <div className="loan-type-options">
                {loanTypes.map(({ value, label: loanLabel }) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={values.loanTypes.includes(value)}
                      onChange={(e) => toggleLoanType(value, e.target.checked)}
                    />
                    <span>{loanLabel}</span>
                  </label>
                ))}
              </div>
            </details>
          </fieldset>
          {fieldErrors.loanTypes && (
            <p className="field-error" role="alert">
              {fieldErrors.loanTypes}
            </p>
          )}
        </div>
      )}

      <div className="field">
        <label htmlFor="limitRupees">
          <span className="row">
            <span>Total credit-card limit (₹)</span>
            <b>{formatINR(rupeesToPaise(values.limitRupees || 0))}</b>
          </span>
        </label>
        <input
          id="limitRupees"
          type="number"
          min={Math.floor(inputLimits.limitPaise.min / 100)}
          max={maxLimitRupees}
          step={10000}
          value={values.limitRupees}
          onChange={(e) => onChange('limitRupees', e.target.value)}
        />
        {fieldErrors.limitRupees && (
          <p className="field-error" role="alert">
            {fieldErrors.limitRupees}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="usedRupees">
          <span className="row">
            <span>Amount of card limit currently used (₹)</span>
            <b>{utilisationPct === null ? '—' : `${utilisationPct}%`}</b>
          </span>
        </label>
        <input
          id="usedRupees"
          type="number"
          min={0}
          max={maxUsedRupees}
          step={1}
          value={values.usedRupees}
          onChange={(e) => onChange('usedRupees', e.target.value)}
        />
        {fieldErrors.usedRupees && (
          <p className="field-error" role="alert">
            {fieldErrors.usedRupees}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="oldestAccountYears">
          <span className="row">
            <span>Age of oldest credit account</span>
            <b>{values.oldestAccountYears} yr</b>
          </span>
        </label>
        <input
          id="oldestAccountYears"
          type="number"
          min={inputLimits.oldestAccountYears.min}
          max={inputLimits.oldestAccountYears.max}
          step={1}
          value={values.oldestAccountYears}
          onChange={(e) => onChange('oldestAccountYears', e.target.value)}
        />
        {fieldErrors.oldestAccountYears && (
          <p className="field-error" role="alert">
            {fieldErrors.oldestAccountYears}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="enquiries6m">
          <span className="row">
            <span>Credit applications in the last 6 months</span>
            <b>{values.enquiries6m}</b>
          </span>
        </label>
        <input
          id="enquiries6m"
          type="number"
          min={inputLimits.enquiries6m.min}
          max={inputLimits.enquiries6m.max}
          step={1}
          value={values.enquiries6m}
          onChange={(e) => onChange('enquiries6m', e.target.value)}
        />
        {fieldErrors.enquiries6m && (
          <p className="field-error" role="alert">
            {fieldErrors.enquiries6m}
          </p>
        )}
      </div>
    </section>
  );
}
