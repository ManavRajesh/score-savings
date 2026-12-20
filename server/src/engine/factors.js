function pluralize(count, singular, plural = `${singular}s`) {
  return count === 1 ? singular : plural;
}

/**
 * Describes report details that may influence a score without claiming exact bureau reason codes.
 */
export function buildScoreFactors({
  lateCount,
  utilisationPct,
  oldestAccountYears,
  enquiries6m,
  hasLoans,
}) {
  const factors = [
    lateCount > 0
      ? {
          id: 'payment-history',
          title: 'Payment history',
          status: 'attention',
          detail: `You entered ${lateCount} ${pluralize(lateCount, 'late payment')} in the last 12 months. Payment history is an important credit factor.`,
        }
      : {
          id: 'payment-history',
          title: 'Payment history',
          status: 'positive',
          detail:
            'You entered no late payments for the last 12 months. Keep paying each account on time.',
        },
    utilisationPct > 30
      ? {
          id: 'card-utilisation',
          title: 'Credit-card utilization',
          status: 'attention',
          detail: `You entered ${utilisationPct}% card utilization. Higher balances compared with available limits may weigh on a credit profile; lowering usage can help.`,
        }
      : {
          id: 'card-utilisation',
          title: 'Credit-card utilization',
          status: 'positive',
          detail: `You entered ${utilisationPct}% card utilization. Keeping balances low compared with available limits is generally helpful.`,
        },
    oldestAccountYears < 3
      ? {
          id: 'account-age',
          title: 'Credit history age',
          status: 'information',
          detail: `Your oldest reported account is ${oldestAccountYears} ${pluralize(oldestAccountYears, 'year')} old. A shorter history gives lenders less time to assess account management.`,
        }
      : {
          id: 'account-age',
          title: 'Credit history age',
          status: 'positive',
          detail: `Your oldest reported account is ${oldestAccountYears} years old. Account age is one part of a credit profile.`,
        },
  ];

  if (enquiries6m > 0) {
    factors.push({
      id: 'recent-enquiries',
      title: 'Recent credit applications',
      status: 'attention',
      detail: `You entered ${enquiries6m} recent ${pluralize(enquiries6m, 'application')} in the last 6 months. Several applications close together may affect a credit profile.`,
    });
  }

  if (hasLoans) {
    factors.push({
      id: 'loans',
      title: 'Loans',
      status: 'information',
      detail:
        'Having loans alone does not determine your score. Payment history and the balances reported by lenders matter.',
    });
  }

  return factors;
}
