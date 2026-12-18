import { formatBps } from '../utils/money.js';

export default function RateBands({
  bands,
  currentRateBps,
  projectedRateBps,
}) {
  // Display bands from lowest score tier to highest (matches prototype layout)
  const ordered = [...bands].reverse();

  return (
    <div>
      <h2>Rate bands used (illustrative)</h2>
      <div className="bands">
        {ordered.map((band) => {
          const isCurrent = band.rateBps === currentRateBps;
          const isProjected = band.rateBps === projectedRateBps;
          const classes = [
            'band',
            isCurrent ? 'current' : '',
            isProjected ? 'projected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div className={classes} key={band.label}>
              <div>{band.label}</div>
              <b>{formatBps(band.rateBps)}</b>
              {(isCurrent || isProjected) && (
                <div className="band-tags">
                  {isCurrent && <span className="band-tag">Current</span>}
                  {isProjected && (
                    <span className="band-tag target">Projected</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
