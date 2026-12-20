import { useState } from 'react';
import { formatINR } from '../utils/money.js';

export default function DebtPlanner({ paydownPaise }) {
  const [months, setMonths] = useState('3');
  const monthsNumber = Number(months);
  const validMonths =
    Number.isInteger(monthsNumber) && monthsNumber >= 1 && monthsNumber <= 24;
  const monthlyPaise = validMonths
    ? Math.ceil(paydownPaise / monthsNumber / 100) * 100
    : null;

  return (
    <section className="debt-planner" aria-label="Debt reduction planner">
      <h2>Credit-card paydown planner</h2>
      {paydownPaise > 0 ? (
        <>
          <p>
            Based on your entered utilization, reducing card balances by about{' '}
            <strong>{formatINR(paydownPaise)}</strong> would reach the 30%
            utilization guidance target.
          </p>
          <div className="field">
            <label htmlFor="paydownMonths">
              Spread this target over how many months?
            </label>
            <input
              id="paydownMonths"
              type="number"
              min={1}
              max={24}
              step={1}
              value={months}
              onChange={(event) => setMonths(event.target.value)}
            />
            {validMonths ? (
              <p className="paydown-estimate" role="status">
                Approximate monthly paydown: {formatINR(monthlyPaise)}
              </p>
            ) : (
              <p className="field-error" role="alert">
                Enter a whole number of months between 1 and 24.
              </p>
            )}
          </div>
        </>
      ) : (
        <p>
          Your entered card utilization is at or below the 30% guidance target;
          no card paydown target was identified.
        </p>
      )}
      <p className="note">
        This is a card-balance planning estimate only. It excludes interest,
        fees, and loan balances; choose a payment you can manage.
      </p>
    </section>
  );
}
