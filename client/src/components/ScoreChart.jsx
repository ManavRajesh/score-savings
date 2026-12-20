const WIDTH = 560;
const HEIGHT = 210;
const PAD = { top: 18, right: 24, bottom: 32, left: 42 };
const Y_TICKS = [300, 500, 650, 750, 900];

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
});

function formatShortDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateFmt.format(d);
}

export default function ScoreChart({ points }) {
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const yForScore = (score) => {
    const clamped = Math.min(900, Math.max(300, score));
    const ratio = (clamped - 300) / 600;
    return PAD.top + plotH * (1 - ratio);
  };

  const xForIndex = (index) => {
    if (points.length <= 1) {
      return PAD.left + plotW / 2;
    }
    return PAD.left + (index / (points.length - 1)) * plotW;
  };

  const coords = points.map((pt, index) => ({
    ...pt,
    x: xForIndex(index),
    y: yForScore(pt.score),
  }));

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <svg
      className="chart-svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Credit score line chart across ${points.length} saved assessments`}
    >
      {Y_TICKS.map((tick) => {
        const y = yForScore(tick);
        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={WIDTH - PAD.right}
              y2={y}
              stroke="var(--line)"
              strokeDasharray="3 3"
            />
            <text
              x={PAD.left - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--mut)"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {coords.length > 1 && (
        <polyline
          fill="none"
          stroke="var(--acc)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
      )}

      {coords.map((pt, index) => {
        const showDate =
          coords.length <= 5 || index === 0 || index === coords.length - 1;
        return (
          <g key={pt.id}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r="5"
              fill="var(--card)"
              stroke="var(--acc)"
              strokeWidth="3"
            />
            <text
              x={pt.x}
              y={pt.y - 10}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="currentColor"
            >
              {pt.score}
            </text>
            {showDate && (
              <text
                x={pt.x}
                y={HEIGHT - 8}
                textAnchor="middle"
                fontSize="11"
                fill="var(--mut)"
              >
                {formatShortDate(pt.reportDate)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
