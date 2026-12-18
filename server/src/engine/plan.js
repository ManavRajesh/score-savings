/**
 * Builds a ranked list of credit-improvement actions sorted by estimatedGain (highest first).
 */
export function buildPlan({
  lateCount,
  limitPaise,
  utilisationPct,
  oldestAccountYears,
  enquiries6m,
}) {
  const actions = [];

  if (lateCount > 0) {
    actions.push({
      id: 'clear-overdue',
      title: 'Clear every overdue amount and turn on autopay',
      estimatedGain: 15 + 10 * Math.min(lateCount, 3),
      timeframe: 'This week. Gains build over 3 to 6 months of on-time payments.',
    });
  }

  if (limitPaise > 0 && utilisationPct > 30) {
    const excessPct = utilisationPct - 30;
    // Integer floor paise; max limit (10 crore = 1e10 paise) * 70 stays well within safe integer range.
    const paydownPaise = Math.floor((limitPaise * excessPct) / 100);

    actions.push({
      id: 'lower-utilisation',
      title: 'Bring card use under 30% of your limit',
      estimatedGain: Math.round(Math.min(60, excessPct * 0.9)),
      timeframe: 'Within 1 month. Usage is read from each monthly statement.',
      paydownPaise,
    });
  }

  if (enquiries6m > 2) {
    actions.push({
      id: 'pause-enquiries',
      title: 'Stop applying for new loans or cards',
      estimatedGain: Math.min(20, (enquiries6m - 2) * 4),
      timeframe: 'Next 6 months. Each application leaves a hard enquiry.',
    });
  }

  if (oldestAccountYears < 3) {
    actions.push({
      id: 'keep-oldest-card',
      title: 'Keep your oldest card open, even if unused',
      estimatedGain: 0,
      timeframe:
        'Ongoing. Account age grows on its own; closing an old account resets it.',
    });
  }

  actions.push({
    id: 'dispute-errors',
    title: 'Check your report for errors and dispute any you find',
    estimatedGain: 0,
    timeframe:
      'This month. Wrong late marks or accounts that are not yours can be removed.',
  });

  return actions.sort((a, b) => b.estimatedGain - a.estimatedGain);
}
