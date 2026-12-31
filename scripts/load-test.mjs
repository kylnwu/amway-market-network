// Concurrency smoke load test for a running PocketBase instance.
//
// Usage:
//   LOAD_BASE_URL=http://127.0.0.1:8090 LOAD_PHONE=13800000001 \
//   LOAD_PASSWORD=pass12345 node scripts/load-test.mjs
//
// It fires 200 concurrent tree reads, then 100 concurrent profile writes
// against the same member (the server serialises SQLite writes).

const baseUrl = (process.env.LOAD_BASE_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const phone = process.env.LOAD_PHONE || '13800000001';
const password = process.env.LOAD_PASSWORD || 'pass12345';
const readCount = Number(process.env.LOAD_READS || 200);
const writeCount = Number(process.env.LOAD_WRITES || 100);

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

async function api(path, options = {}, token = '') {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', token);
  return fetch(`${baseUrl}/api${path}`, { ...options, headers });
}

async function runBatch(label, count, task) {
  const started = Date.now();
  const results = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const t0 = performance.now();
      try {
        const response = await task(index);
        const text = await response.text();
        return {
          ok: response.ok,
          status: response.status,
          ms: performance.now() - t0,
          error: response.ok ? '' : text.slice(0, 160),
        };
      } catch (error) {
        return { ok: false, status: 0, ms: performance.now() - t0, error: String(error) };
      }
    }),
  );
  const duration = Date.now() - started;
  const ok = results.filter((item) => item.ok);
  const failures = results.filter((item) => !item.ok);
  const latencies = ok.map((item) => item.ms);
  console.log(
    JSON.stringify(
      {
        label,
        requests: count,
        ok: ok.length,
        failed: failures.length,
        duration_ms: duration,
        rps: Math.round((count / duration) * 1000),
        p50_ms: Math.round(percentile(latencies, 50)),
        p95_ms: Math.round(percentile(latencies, 95)),
        p99_ms: Math.round(percentile(latencies, 99)),
        errors: failures.slice(0, 5).map((item) => ({ status: item.status, error: item.error })),
      },
      null,
      2,
    ),
  );
  return { ok: ok.length, failed: failures.length };
}

const loginResponse = await api('/auth/member/login', {
  method: 'POST',
  body: JSON.stringify({ phone, password }),
});
if (!loginResponse.ok) {
  console.error('login failed', loginResponse.status, await loginResponse.text());
  process.exit(1);
}
const login = await loginResponse.json();
const token = login.data.token;

const meResponse = await api('/me', {}, token);
const me = (await meResponse.json()).data.member;

// Warm up the connection and the server-side tree cache/paths.
for (let i = 0; i < 5; i += 1) await api('/me/tree', {}, token);

await runBatch('read-tree-200', readCount, () => api('/me/tree', {}, token));

const writes = await runBatch('write-profile-100', writeCount, (index) =>
  api(
    '/me',
    {
      method: 'PATCH',
      body: JSON.stringify({ nickname: `压测${index + 1}` }),
    },
    token,
  ),
);

// Restore the original nickname regardless of the write batch outcome.
await api(
  '/me',
  {
    method: 'PATCH',
    body: JSON.stringify({ nickname: me.nickname }),
  },
  token,
);

if (writes.failed > 0) process.exitCode = 2;
