import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePreview } from '../hooks/usePreview.js';

const BASE_PAYLOAD = {
  score: 690,
  reportDate: '2026-12-01',
  lateCount: 1,
  limitPaise: 20_000_000,
  utilisationPct: 65,
  oldestAccountYears: 2,
  enquiries6m: 3,
};

describe('usePreview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('debounces rapid input changes by 300ms and sends only the latest request', async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ plan: [{ id: 'protect-payment-history' }] }),
    });

    const { result, rerender } = renderHook(
      ({ payload }) => usePreview(payload, true),
      { initialProps: { payload: BASE_PAYLOAD } }
    );

    rerender({ payload: { ...BASE_PAYLOAD, score: 700 } });
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(fetch).not.toHaveBeenCalled();

    rerender({ payload: { ...BASE_PAYLOAD, score: 710 } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const bodySent = JSON.parse(fetch.mock.calls[0][1].body);
    expect(bodySent.score).toBe(710);
    expect(result.current.data).toEqual({
      plan: [{ id: 'protect-payment-history' }],
    });
    expect(result.current.loading).toBe(false);
  });

  it('aborts an in-flight request when inputs change and keeps previous data while loading', async () => {
    const signals = [];
    let resolveFirst;
    let resolveSecond;

    fetch
      .mockImplementationOnce((_url, init) => {
        signals.push(init.signal);
        return Promise.resolve({
          ok: true,
            json: async () => ({ plan: [{ id: 'protect-payment-history' }] }),
        });
      })
      .mockImplementationOnce((_url, init) => {
        signals.push(init.signal);
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      })
      .mockImplementationOnce((_url, init) => {
        signals.push(init.signal);
        return new Promise((resolve) => {
          resolveSecond = resolve;
        });
      });

    const { result, rerender } = renderHook(
      ({ payload }) => usePreview(payload, true),
      { initialProps: { payload: BASE_PAYLOAD } }
    );

    // Complete initial preview
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current.data).toEqual({
      plan: [{ id: 'protect-payment-history' }],
    });

    // Start second preview (remains in-flight)
    rerender({ payload: { ...BASE_PAYLOAD, score: 700 } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toEqual({
      plan: [{ id: 'protect-payment-history' }],
    });
    expect(signals[1].aborted).toBe(false);

    // Change inputs again and trigger third preview: second signal must abort
    rerender({ payload: { ...BASE_PAYLOAD, score: 720 } });
    expect(signals[1].aborted).toBe(true);

    // Late resolution of aborted second request should be ignored
    await act(async () => {
      resolveFirst({
        ok: true,
        json: async () => ({ plan: [{ id: 'wrong-stale-result' }] }),
      });
    });

    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toEqual({
      plan: [{ id: 'protect-payment-history' }],
    });

    await act(async () => {
      resolveSecond({
        ok: true,
        json: async () => ({ plan: [{ id: 'lower-utilisation' }] }),
      });
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual({
      plan: [{ id: 'lower-utilisation' }],
    });
  });
});
