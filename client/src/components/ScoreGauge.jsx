const ARC_LENGTH = Math.PI * 90;

function dashForScore(score, minScore, maxScore) {
  const span = Math.max(1, maxScore - minScore);
  const ratio = (Math.min(maxScore, Math.max(minScore, score)) - minScore) / span;
  return `${ratio * ARC_LENGTH} ${ARC_LENGTH}`;
}

export default function ScoreGauge({
  currentScore,
  projectedScore,
  cappedAt900,
  minScore,
  maxScore,
}) {
  return (
    <div className="gauge-wrap">
      <svg
        className="gauge-svg"
        viewBox="0 0 220 130"
        role="img"
        aria-label={`Projected credit score ${projectedScore} from ${currentScore}`}
      >
        <path
          d="M20 110 A90 90 0 0 1 200 110"
          fill="none"
          stroke="var(--line)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          className="gauge-arc"
          d="M20 110 A90 90 0 0 1 200 110"
          fill="none"
          stroke="var(--acc2)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={dashForScore(projectedScore, minScore, maxScore)}
        />
        <path
          className="gauge-arc"
          d="M20 110 A90 90 0 0 1 200 110"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={dashForScore(currentScore, minScore, maxScore)}
        />
        <text
          x="110"
          y="98"
          textAnchor="middle"
          fontSize="34"
          fontWeight="800"
          fill="currentColor"
        >
          {projectedScore}
        </text>
        <text
          x="110"
          y="120"
          textAnchor="middle"
          fontSize="11"
          fill="var(--mut)"
        >
          from {currentScore} in about 6 months
        </text>
      </svg>

      {cappedAt900 && <span className="cap-note">Capped at 900</span>}
    </div>
  );
}
