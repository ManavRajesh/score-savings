import { formatINR, rupeesToPaise } from '../utils/money.js';

export default function InputForm({
  values,
  config,
  fieldErrors,
  onChange,
}) {
  const { inputLimits, tenureRange } = config;
  const maxLimitRupees = Math.floor(inputLimits.limitPaise.max / 100);
  const minLoanRupees = Math.ceil(inputLimits.loanPaise.min / 100);
  const maxLoanRupees = Math.floor(inputLimits.loanPaise.max / 100);

  return (
    <section className="card" aria-label="Your credit details">
      <div className="field">
        <label htmlFor="score">
          <span className="row">
            <span>Current score</span>
            <b>{values.score}</b>
          </span>
        </label>
        <input
          id="score"
          type="range"
          min={inputLimits.score.min}
          max={inputLimits.score.max}
          step={1}
          value={values.score}
          onChange={(e) => onChange('score', Number(e.target.value))}
        />
      </div>

      <div className="field">
        <label htmlFor="lateCount">Late payments in the last 12 months</label>
        <select
          id="lateCount"
          value={values.lateCount}
          onChange={(e) => onChange('lateCount', Number(e.target.value))}
        >
          <option value={0}>None</option>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3 or more</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="limitRupees">
          <span className="row">
            <span>Total credit card limit (₹)</span>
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
        <label htmlFor="utilisationPct">
          <span className="row">
            <span>Share of limit you use</span>
            <b>{values.utilisationPct}%</b>
          </span>
        </label>
        <input
          id="utilisationPct"
          type="range"
          min={inputLimits.utilisationPct.min}
          max={inputLimits.utilisationPct.max}
          step={1}
          value={values.utilisationPct}
          onChange={(e) => onChange('utilisationPct', Number(e.target.value))}
        />
      </div>

      <div className="field">
        <label htmlFor="oldestAccountYears">
          <span className="row">
            <span>Oldest account age</span>
            <b>{values.oldestAccountYears} yr</b>
          </span>
        </label>
        <input
          id="oldestAccountYears"
          type="range"
          min={inputLimits.oldestAccountYears.min}
          max={inputLimits.oldestAccountYears.max}
          step={1}
          value={values.oldestAccountYears}
          onChange={(e) => onChange('oldestAccountYears', Number(e.target.value))}
        />
      </div>

      <div className="field">
        <label htmlFor="enquiries6m">
          <span className="row">
            <span>Loan or card applications in 6 months</span>
            <b>{values.enquiries6m}</b>
          </span>
        </label>
        <input
          id="enquiries6m"
          type="range"
          min={inputLimits.enquiries6m.min}
          max={inputLimits.enquiries6m.max}
          step={1}
          value={values.enquiries6m}
          onChange={(e) => onChange('enquiries6m', Number(e.target.value))}
        />
      </div>

      <div className="field">
        <label htmlFor="loanRupees">
          <span className="row">
            <span>Home loan you want (₹)</span>
            <b>{formatINR(rupeesToPaise(values.loanRupees || 0))}</b>
          </span>
        </label>
        <input
          id="loanRupees"
          type="number"
          min={minLoanRupees}
          max={maxLoanRupees}
          step={100000}
          value={values.loanRupees}
          onChange={(e) => onChange('loanRupees', e.target.value)}
        />
        {fieldErrors.loanRupees && (
          <p className="field-error" role="alert">
            {fieldErrors.loanRupees}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="tenureYears">
          <span className="row">
            <span>Home loan tenure</span>
            <b>{values.tenureYears} years</b>
          </span>
        </label>
        <input
          id="tenureYears"
          type="range"
          min={tenureRange.min}
          max={tenureRange.max}
          step={1}
          value={values.tenureYears}
          onChange={(e) => onChange('tenureYears', Number(e.target.value))}
        />
      </div>
    </section>
  );
}
