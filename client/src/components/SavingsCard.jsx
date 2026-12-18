import { formatBps, formatINR } from '../utils/money.js';

export default function SavingsCard({ savings, alreadyInTopBand }) {
  const {
    currentRateBps,
    projectedRateBps,
    savingMonthlyPaise,
    savingTotalPaise,
  } = savings;

  let headline;
  let detail;

  if (savingTotalPaise > 0) {
    headline = formatINR(savingTotalPaise);
    detail = `About ${formatINR(savingMonthlyPaise)} less every month, as the rate moves from ${formatBps(currentRateBps)} to ${formatBps(projectedRateBps)}.`;
  } else if (alreadyInTopBand) {
    headline = 'Top rate unlocked';
    detail = `You are already in the best rate band (${formatBps(currentRateBps)}).`;
  } else {
    headline = 'No change';
    detail =
      'These steps do not move you into a cheaper rate band yet. Your score still improves.';
  }

  return (
    <div>
      <div className="mut">Possible saving on your home loan</div>
      <div className="big">{headline}</div>
      <div className="mut">{detail}</div>
    </div>
  );
}
