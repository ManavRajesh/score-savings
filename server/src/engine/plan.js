import { LOAN_TYPES, RECOMMENDED_UTILISATION_PCT } from './config.js';

export const ACTION_IDS = Object.freeze([
  'protect-payment-history',
  'lower-utilisation',
  'review-report',
  'pause-applications',
  'keep-oldest-account',
]);

const PRIORITY_ORDER = Object.freeze({
  high: 0,
  medium: 1,
  ongoing: 2,
});

/**
 * Builds practical next steps from the credit-report details a user provides.
 * Priorities describe what to address first, not predicted score gains.
 */
export function buildPlan({
  lateCount,
  limitPaise,
  utilisationPct,
  oldestAccountYears,
  enquiries6m,
  hasLoans,
  loanTypes,
}) {
  const actions = [];
  const latePaymentLabel = lateCount === 1 ? 'late payment' : 'late payments';
  const enquiryLabel = enquiries6m === 1 ? 'recent enquiry' : 'recent enquiries';
  const reportedLoanTypes = Object.keys(LOAN_TYPES)
    .filter((type) => loanTypes.includes(type))
    .map((type) => LOAN_TYPES[type]);
  const loanList = reportedLoanTypes.join(', ');

  actions.push({
    id: 'protect-payment-history',
    title: 'Pay every account on time',
    priority: lateCount > 0 ? 'high' : 'ongoing',
    reason:
      lateCount > 0
        ? `Your report shows ${lateCount} ${latePaymentLabel} in the last 12 months. Check whether any account is still overdue.${hasLoans ? ` You also reported: ${loanList}.` : ''}`
        : hasLoans
          ? `On-time payments on your reported ${loanList} help maintain a healthy credit history.`
          : 'On-time payments help maintain a healthy credit history.',
    steps: hasLoans
      ? [
          'Check due dates for each reported loan and contact the lender if an account is overdue.',
          'Set reminders or autopay for at least the minimum due on each account.',
          'Check a later report to confirm the loan payment history is reflected.',
        ]
      : [
          'If an account is currently overdue, contact the lender and arrange to bring it current.',
          'Set due-date reminders or autopay for at least the minimum payment.',
          'Check a later report to confirm the payment history is updated.',
        ],
    timeframe: 'Start now and keep the routine going.',
  });

  if (
    limitPaise > 0 &&
    utilisationPct > RECOMMENDED_UTILISATION_PCT
  ) {
    const excessPct = utilisationPct - RECOMMENDED_UTILISATION_PCT;
    const paydownPaise = Math.ceil((limitPaise * excessPct) / 100);

    actions.push({
      id: 'lower-utilisation',
      title: 'Reduce credit-card balances',
      priority: 'high',
      reason: `Your reported utilization is ${utilisationPct}%. A balance around ${RECOMMENDED_UTILISATION_PCT}% of your total limit or lower is a useful target; lower is generally better.`,
      steps: [
        'Check current balances on each card; the displayed paydown estimate uses the total limit and utilization you entered.',
        'Prioritize the card with the highest utilization if you have multiple cards.',
        'Avoid adding new charges while paying balances down.',
      ],
      timeframe: 'Before the next statement is reported, if affordable.',
      paydownPaise,
    });
  }

  actions.push({
    id: 'review-report',
    title: 'Check your report for errors',
    priority: 'medium',
    reason:
      'Incorrect late payments, balances, or accounts can affect how lenders view your credit history.',
    steps: [
      'Compare account names, balances, payment status, and enquiries with your own records.',
      'If something is wrong, raise a dispute with the credit bureau and the lender that supplied the information.',
      'Keep the dispute reference and check a later report for the result.',
    ],
    timeframe: 'Review your report now, then follow up on any dispute.',
  });

  if (enquiries6m > 0) {
    actions.push({
      id: 'pause-applications',
      title: 'Avoid applications you do not need',
      priority: 'medium',
      reason: `Your report shows ${enquiries6m} ${enquiryLabel}. New applications may create additional hard enquiries.`,
      steps: [
        'Apply only when you have a clear need for credit.',
        'Before applying, compare eligibility and likely terms to avoid unnecessary applications.',
      ],
      timeframe: 'For the next few months, where practical.',
    });
  }

  if (oldestAccountYears < 3) {
    actions.push({
      id: 'keep-oldest-account',
      title: 'Keep your oldest account open if it suits you',
      priority: 'ongoing',
      reason: `Your oldest reported account is about ${oldestAccountYears} year(s) old. Account age grows over time.`,
      steps: [
        'Consider the account’s fees and whether you can manage it safely before deciding to keep it.',
        'Do not close an account solely to try to improve your score.',
      ],
      timeframe: 'Ongoing; review fees and account terms periodically.',
    });
  }

  return actions.sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  );
}
