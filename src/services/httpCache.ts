const textCache = new Map<string, string>();
const jsonCache = new Map<string, unknown>();
const MAX_CACHE_ENTRIES = 64;

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

export interface FetchRetryOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: string;
  useCache?: boolean;
}

async function fetchWithRetry(url: string, opts: FetchRetryOptions = {}): Promise<Response> {
  const timeoutMs = opts.timeoutMs ?? 15000;
  const retries = opts.retries ?? 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: opts.method ?? 'GET',
        headers: opts.headers,
        body: opts.body,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.status === 429 || (response.status >= 500 && attempt < retries)) {
        await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Request failed: ${url}`);
}

export async function fetchTextCached(url: string, opts: FetchRetryOptions = {}): Promise<string> {
  const useCache = opts.useCache ?? (opts.method ?? 'GET') === 'GET';
  if (useCache && textCache.has(url)) {
    return textCache.get(url)!;
  }

  const res = await fetchWithRetry(url, opts);
  const text = await res.text();
  if (useCache) {
    setBoundedCache(textCache, url, text);
  }
  return text;
}

export async function fetchJsonCached<T>(url: string, opts: FetchRetryOptions = {}): Promise<T> {
  const cacheKey = opts.body ? `${url}::${opts.body}` : url;
  const useCache = opts.useCache ?? true;
  if (useCache && jsonCache.has(cacheKey)) {
    return jsonCache.get(cacheKey) as T;
  }

  const res = await fetchWithRetry(url, {
    ...opts,
    headers: {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...opts.headers,
    },
  });

  if (res.status === 204) {
    return null as T;
  }

  const data = (await res.json()) as T;
  if (useCache) {
    setBoundedCache(jsonCache, cacheKey, data);
  }
  return data;
}
