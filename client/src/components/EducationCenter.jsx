const TOPICS = [
  {
    title: 'Pay on time',
    detail:
      'Payment history is an important part of a credit profile. Contact a lender if you are struggling to make a payment, and review later reports to confirm updates.',
  },
  {
    title: 'Keep card balances manageable',
    detail:
      'Credit utilization compares card balances with available limits. Lower utilization is generally helpful; the 30% target in this app is guidance, not a universal cutoff.',
  },
  {
    title: 'Apply for credit thoughtfully',
    detail:
      'Several credit applications close together may affect a credit profile. Compare terms and apply when you have a clear need.',
  },
  {
    title: 'Understand account age and loans',
    detail:
      'Longer account histories give lenders more information. Having a loan alone does not guarantee a score increase or decrease; repayment history and reported balances matter.',
  },
  {
    title: 'Review your credit report',
    detail:
      'Check account names, balances, payment status, and enquiries. If something appears incorrect, contact the lender and bureau to ask about their dispute process.',
  },
];

export default function EducationCenter() {
  return (
    <section className="card education-center" aria-label="Credit education">
      <h2>Credit education centre</h2>
      <p className="mut">
        Practical basics to help you understand your report and next steps.
      </p>
      {TOPICS.map((topic) => (
        <details key={topic.title}>
          <summary>{topic.title}</summary>
          <p className="mut">{topic.detail}</p>
        </details>
      ))}
      <p className="note">
        Credit scoring models differ. These general principles are educational,
        not financial or legal advice.
      </p>
    </section>
  );
}
