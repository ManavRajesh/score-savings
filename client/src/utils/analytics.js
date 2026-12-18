import { getDeviceId } from '../api/client.js';

const ALLOWED_EVENTS = new Set([
  'assessment_started',
  'assessment_completed',
  'action_expanded',
  'progress_viewed',
]);

const ALLOWED_PROP_KEYS = new Set(['actionId', 'expanded', 'hasSavings', 'count']);

function sanitizeProperties(raw) {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const clean = {};
  for (const key of Object.keys(raw)) {
    if (ALLOWED_PROP_KEYS.has(key) && raw[key] !== undefined) {
      clean[key] = raw[key];
    }
  }
  return clean;
}

function getEventsUrl() {
  const base = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(
    /\/+$/,
    ''
  );
  return `${base}/v1/events`;
}

export function createAnalyticsClient({
  flushIntervalMs = 5000,
  maxBatchSize = 10,
} = {}) {
  const queue = [];
  let timerId = null;
  let bound = false;

  function clearTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function flush({ useBeacon = false } = {}) {
    clearTimer();
    if (queue.length === 0) {
      return;
    }

    const batch = queue.splice(0, queue.length);
    const url = getEventsUrl();
    const deviceId = getDeviceId();

    if (
      useBeacon &&
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function'
    ) {
      const payload = JSON.stringify({ deviceId, events: batch });
      // text/plain avoids CORS preflight during page unload
      const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
      if (navigator.sendBeacon(url, blob)) {
        return;
      }
    }

    if (typeof fetch === 'function') {
      fetch(url, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': deviceId,
        },
        body: JSON.stringify({ events: batch }),
      }).catch(() => {});
    }
  }

  function track(name, properties = {}) {
    if (!ALLOWED_EVENTS.has(name)) {
      return;
    }

    queue.push({
      name,
      properties: sanitizeProperties(properties),
    });

    if (queue.length >= maxBatchSize) {
      flush();
      return;
    }

    if (timerId === null) {
      timerId = setTimeout(() => {
        timerId = null;
        flush();
      }, flushIntervalMs);
    }
  }

  function onPageHide() {
    flush({ useBeacon: true });
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      flush({ useBeacon: true });
    }
  }

  function bindLifecycleListeners() {
    if (bound || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    bound = true;
  }

  function unbindLifecycleListeners() {
    if (!bound || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    clearTimer();
    queue.length = 0;
    bound = false;
  }

  return {
    track,
    flush,
    bindLifecycleListeners,
    unbindLifecycleListeners,
  };
}

export const analytics = createAnalyticsClient();

if (typeof window !== 'undefined') {
  analytics.bindLifecycleListeners();
}

export function track(name, properties) {
  analytics.track(name, properties);
}
