export function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

export function createTransport(getLegacyId) {
  let handshake;
  async function request(path, options, consume) {
    if (path !== '/api/health' && handshake) await handshake;
    const controller = new AbortController();
    const signal = options.signal;
    const abort = () => controller.abort(signal.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(
      () => controller.abort(new DOMException('Request timed out', 'TimeoutError')),
      110000
    );
    try {
      const headers = new Headers(options.headers);
      const legacyId = getLegacyId();
      if (legacyId && path === '/api/health') headers.set('X-User-Id', legacyId);
      if (options.body) headers.set('Content-Type', 'application/json');
      if (options.method && options.method !== 'GET' && !headers.has('Idempotency-Key'))
        headers.set('Idempotency-Key', requestId());
      const response = await fetch(path, {
        ...options,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const error = new Error(data.error || 'HTTP ' + response.status);
        error.code = data.code;
        error.status = response.status;
        throw error;
      }
      return await consume(response);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    }
  }
  function json(path, options = {}) {
    const promise = request(path, options, (res) => res.json());
    if (path === '/api/health') handshake = promise.catch(() => {});
    return promise;
  }
  async function chat(path, body, signal, id, onChunk) {
    return request(
      path,
      {
        method: 'POST',
        body: JSON.stringify({ ...body, stream: true }),
        signal,
        headers: { Accept: 'text/event-stream', 'Idempotency-Key': id }
      },
      async (res) => {
        if (!res.headers.get('content-type')?.includes('text/event-stream')) return res.json();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '',
          currentEvent = 'message',
          data = [],
          final;
        function dispatch() {
          if (!data.length) return;
          const payload = JSON.parse(data.join('\n'));
          if (currentEvent === 'chunk' && typeof payload.text === 'string') onChunk(payload.text);
          else if (currentEvent === 'done') final = payload;
          else if (currentEvent === 'error') throw new Error(payload.error || 'Stream error');
          data = [];
          currentEvent = 'message';
        }
        try {
          while (!final) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            if (buffer.length > 1024 * 1024) throw new Error('Stream event exceeds limit');
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop();
            if (done && buffer) {
              lines.push(buffer);
              buffer = '';
            }
            for (const line of lines) {
              if (line === '') dispatch();
              else if (line.startsWith('event:')) currentEvent = line.slice(6).trim();
              else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
            }
            if (done) {
              dispatch();
              break;
            }
          }
          if (!final) throw new Error('Stream ended before completion');
          return final;
        } finally {
          await reader.cancel().catch(() => {});
          reader.releaseLock();
        }
      }
    );
  }
  return { json, chat };
}
