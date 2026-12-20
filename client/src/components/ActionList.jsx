import { useState } from 'react';
import { formatINR } from '../utils/money.js';

const PRIORITY_LABELS = {
  high: 'Address first',
  medium: 'Review',
  ongoing: 'Keep up',
};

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
      <h2>Your recommended next steps</h2>
      {plan.length === 0 ? (
        <p className="mut">
          No specific actions were identified from these details. Keep paying on
          time and review your report regularly.
        </p>
      ) : (
        plan.map((action) => {
          const isExpanded = Boolean(expandedIds[action.id]);
          const amount =
            action.paydownPaise > 0
              ? ` (about ${formatINR(action.paydownPaise)})`
              : '';

          return (
            <div className="act" key={action.id}>
              <button
                type="button"
                className="act-toggle"
                aria-expanded={isExpanded}
                onClick={() => toggleAction(action.id)}
              >
                <span className="act-title">
                  {action.title}
                  {amount}
                </span>
                <span className={`priority priority-${action.priority}`}>
                  {PRIORITY_LABELS[action.priority]}
                </span>
              </button>
              {isExpanded && (
                <div className="action-detail">
                  <p>{action.reason}</p>
                  <ol>
                    {action.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <span className="when">{action.timeframe}</span>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
