import { useState } from 'react';
import { formatINR } from '../utils/money.js';

export default function ActionList({ plan, onActionExpand }) {
  const [expandedIds, setExpandedIds] = useState({});

  function toggleAction(id) {
    setExpandedIds((prev) => {
      const nextExpanded = !prev[id];
      if (nextExpanded) {
        onActionExpand?.(id);
      }
      return { ...prev, [id]: nextExpanded };
    });
  }

  return (
    <div>
      <h2>Do these, in this order</h2>
      {plan.length === 0 ? (
        <p className="mut">No actions needed for the current inputs.</p>
      ) : (
        plan.map((action) => {
          const isExpanded = Boolean(expandedIds[action.id]);
          const title =
            action.paydownPaise && action.paydownPaise > 0
              ? `${action.title}: pay down about ${formatINR(action.paydownPaise)}`
              : action.title;

          return (
            <div className="act" key={action.id}>
              <button
                type="button"
                className="act-toggle"
                aria-expanded={isExpanded}
                onClick={() => toggleAction(action.id)}
              >
                <span className="act-title">{title}</span>
                <span className="gain">
                  {action.estimatedGain > 0
                    ? `+${action.estimatedGain} pts`
                    : 'Protects score'}
                </span>
              </button>
              {isExpanded && <span className="when">{action.timeframe}</span>}
            </div>
          );
        })
      )}
    </div>
  );
}
