const STATUS_LABELS = {
  attention: 'Review',
  information: 'Context',
  positive: 'On track',
};

export default function ScoreFactors({ factors }) {
  return (
    <section className="score-factors" aria-label="Possible score factors">
      <h2>Factors that may be affecting your score</h2>
      <p className="mut">
        Based on the details you entered. Only your credit report can confirm
        the specific reasons behind a score.
      </p>
      <ul className="factor-list">
        {factors.map((factor) => (
          <li className="factor" key={factor.id}>
            <div className="row">
              <strong>{factor.title}</strong>
              <span className={`factor-status factor-${factor.status}`}>
                {STATUS_LABELS[factor.status]}
              </span>
            </div>
            <p className="mut">{factor.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
