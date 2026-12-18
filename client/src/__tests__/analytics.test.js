import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnalyticsClient } from '../utils/analytics.js';

describe('analytics helper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('batches events, strips unknown PII fields, and flushes on timer via fetch keepalive', () => {
    const client = createAnalyticsClient({ flushIntervalMs: 5000 });

    client.track('assessment_started', { email: 'secret@example.com' });
    client.track('action_expanded', { actionId: 'lower-utilisation', expanded: true });

    expect(fetch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(5000);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/v1\/events$/);
    expect(init.keepalive).toBe(true);
    expect(init.headers['X-Device-Id']).toBeTypeOf('string');

    const sent = JSON.parse(init.body);
    expect(sent.events).toEqual([
      { name: 'assessment_started', properties: {} },
      {
        name: 'action_expanded',
        properties: { actionId: 'lower-utilisation', expanded: true },
      },
    ]);
  });

  it('flushes on pagehide using navigator.sendBeacon', async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: sendBeacon,
    });

    const client = createAnalyticsClient({ flushIntervalMs: 5000 });
    client.bindLifecycleListeners();
    client.track('progress_viewed');

    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();

    const [url, blob] = sendBeacon.mock.calls[0];
    expect(url).toMatch(/\/v1\/events$/);
    expect(blob).toBeInstanceOf(Blob);

    vi.useRealTimers();
    const text = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    const parsed = JSON.parse(text);
    expect(parsed.deviceId).toBeTypeOf('string');
    expect(parsed.events).toEqual([{ name: 'progress_viewed', properties: {} }]);

    client.unbindLifecycleListeners();
  });

  it('falls back to fetch keepalive when sendBeacon returns false', () => {
    const sendBeacon = vi.fn().mockReturnValue(false);
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: sendBeacon,
    });

    const client = createAnalyticsClient({ flushIntervalMs: 5000 });
    client.bindLifecycleListeners();
    client.track('assessment_completed', { hasSavings: true });

    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].keepalive).toBe(true);

    client.unbindLifecycleListeners();
  });
});
