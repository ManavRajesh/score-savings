import { useEffect, useState } from 'react';
import { fetchPreview } from '../api/client.js';

const DEBOUNCE_MS = 300;

/**
 * Debounces live preview requests (300ms) and aborts stale in-flight calls.
 * Keeps the previous data visible while a new preview request is in flight.
 */
export function usePreview(payload, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const payloadKey = payload ? JSON.stringify(payload) : '';

  useEffect(() => {
    if (!enabled || !payload) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const timerId = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        const nextData = await fetchPreview(payload, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setData(nextData);
          setLoading(false);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        setError(
          err?.message || 'Unable to calculate preview. Adjust inputs or try again.'
        );
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timerId);
      controller.abort();
    };
  }, [payloadKey, enabled]);

  return { data, loading, error };
}
