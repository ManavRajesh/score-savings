const DEVICE_ID_STORAGE_KEY = 'score_savings_device_id';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Returns the persistent anonymous UUID for this browser without logging or displaying it.
 */
export function getDeviceId() {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && UUID_RE.test(existing)) {
      return existing;
    }
    const created = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL;
  if (configured !== undefined) {
    return configured.replace(/\/+$/, '');
  }
  return import.meta.env.DEV ? 'http://localhost:4000' : '';
}

export async function apiFetch(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const url = `${getApiBaseUrl()}${path}`;
  const requestHeaders = {
    'X-Device-Id': getDeviceId(),
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the server. Check that the backend is running and try again.'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.error?.message ||
      `Request failed with status ${response.status}. Check your inputs and try again.`;
    throw new ApiError(
      response.status,
      data?.error?.code || 'REQUEST_FAILED',
      message,
      data?.error?.details
    );
  }

  return data;
}

export function fetchConfig({ signal } = {}) {
  return apiFetch('/v1/config', { method: 'GET', signal });
}

export function fetchPreview(payload, { signal } = {}) {
  return apiFetch('/v1/preview', { method: 'POST', body: payload, signal });
}

export function saveAssessment(payload, { idempotencyKey, signal } = {}) {
  return apiFetch('/v1/assessments', {
    method: 'POST',
    body: payload,
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
    signal,
  });
}

export function updateAssessmentAction(
  assessmentId,
  actionId,
  completed,
  { signal } = {}
) {
  return apiFetch(
    `/v1/assessments/${assessmentId}/actions/${actionId}`,
    {
      method: 'PATCH',
      body: { completed },
      signal,
    }
  );
}

export function fetchProgress({ signal } = {}) {
  return apiFetch('/v1/progress', { method: 'GET', signal });
}
