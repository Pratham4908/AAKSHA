import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index.js';

function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  return new Promise<{ baseUrl: string; close: () => Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((res) => server.close(() => res())),
      });
    });
  });
}

test('GET /api/health and /api/status respond cleanly', async () => {
  const srv = await startTestServer();
  try {
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean };
    assert.equal(health.ok, true);

    const statusRes = await fetch(`${srv.baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const status = (await statusRes.json()) as {
      goldenHour: { configured: boolean };
      onDeviceCV: { configured: boolean };
    };
    assert.equal(status.goldenHour.configured, true);
    assert.equal(status.onDeviceCV.configured, true);
  } finally {
    await srv.close();
  }
});

test('POST /api/coach/analyze-photo rejects invalid image payloads with 400', async () => {
  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/api/coach/analyze-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: 'invalid' }),
    });
    assert.equal(res.status, 400);
  } finally {
    await srv.close();
  }
});

test('GET /api/golden-hour validates coordinates', async () => {
  const srv = await startTestServer();
  try {
    const badRes = await fetch(`${srv.baseUrl}/api/golden-hour?lat=999&lng=10`);
    assert.equal(badRes.status, 400);
  } finally {
    await srv.close();
  }
});
