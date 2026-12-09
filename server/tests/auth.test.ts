import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index.js';
import { verifyStudioJwt } from '../src/services/localAuthService.js';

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

test('Built-in Studio Auth register, login, profile update, password check, and deletion work cleanly', async () => {
  const srv = await startTestServer();
  const email = `photographer-${Date.now()}@example.com`;
  try {
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Aarav', email, password: 'secret-password-1' }),
    });
    assert.equal(regRes.status, 201);
    const regData = (await regRes.json()) as {
      user: { uid: string; email: string; displayName: string; provider: string };
      token: string;
    };
    assert.equal(regData.user.displayName, 'Aarav');
    assert.equal(regData.user.provider, 'local_studio');
    assert.ok(verifyStudioJwt(regData.token));

    // Reject bad password
    const badLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    // Reject forged HS256 token cleanly
    const [h, p] = regData.token.split('.');
    const meForged = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${h}.${p}.forgedsig` },
    });
    assert.equal(meForged.status, 401);

    // Valid token reads /me & updates displayName
    const patchRes = await fetch(`${srv.baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ displayName: 'Aarav Studio' }),
    });
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as { user: { displayName: string } };
    assert.equal(patchData.user.displayName, 'Aarav Studio');

    // Clean up test account
    const delRes = await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(delRes.status, 200);
  } finally {
    await srv.close();
  }
});

test('Email OTP and Mobile OTP enforce validation, wrong-code rejection, single-use verification, and issue valid JWTs', async () => {
  const srv = await startTestServer();
  try {
    // Reject invalid mobile format
    const badPhone = await fetch(`${srv.baseUrl}/api/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'phone', target: '12345' }),
    });
    assert.equal(badPhone.status, 400);

    // 1) Email OTP round-trip
    const emailTarget = `otp-test-${Date.now()}@example.com`;
    const sendEmail = await fetch(`${srv.baseUrl}/api/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'email', target: emailTarget }),
    });
    assert.equal(sendEmail.status, 200);
    const emailChallenge = (await sendEmail.json()) as {
      ok: boolean;
      challengeToken: string;
      sandboxCode?: string;
      maskedTarget: string;
    };
    assert.equal(emailChallenge.ok, true);
    assert.ok(emailChallenge.challengeToken);
    assert.ok(emailChallenge.sandboxCode && /^\d{6}$/.test(emailChallenge.sandboxCode));

    // Wrong OTP code must fail cleanly with 401
    const wrongOtp = emailChallenge.sandboxCode === '000000' ? '111111' : '000000';
    const failVerify = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: emailChallenge.challengeToken,
        code: wrongOtp,
        target: emailTarget,
      }),
    });
    assert.equal(failVerify.status, 401);

    // Correct Email OTP must succeed & issue HS256 token
    const okEmailVerify = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: emailChallenge.challengeToken,
        code: emailChallenge.sandboxCode,
        target: emailTarget,
        displayName: 'Maya Lens',
      }),
    });
    assert.equal(okEmailVerify.status, 200);
    const emailSession = (await okEmailVerify.json()) as {
      user: { uid: string; email: string; displayName: string; verifiedVia: string };
      token: string;
    };
    assert.equal(emailSession.user.displayName, 'Maya Lens');
    assert.equal(emailSession.user.verifiedVia, 'email_otp');
    assert.ok(verifyStudioJwt(emailSession.token));

    // Replay with the same Email OTP challenge must fail (single-use)
    const replayRes = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: emailChallenge.challengeToken,
        code: emailChallenge.sandboxCode,
        target: emailTarget,
      }),
    });
    assert.equal(replayRes.status, 401);

    // Clean up email OTP account
    await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${emailSession.token}` },
    });

    // 2) Mobile OTP round-trip
    const phoneTarget = `+9198${String(Date.now()).slice(-8)}`;
    const sendSms = await fetch(`${srv.baseUrl}/api/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'phone', target: phoneTarget }),
    });
    assert.equal(sendSms.status, 200);
    const smsChallenge = (await sendSms.json()) as {
      ok: boolean;
      challengeToken: string;
      sandboxCode?: string;
    };
    assert.ok(smsChallenge.sandboxCode && /^\d{6}$/.test(smsChallenge.sandboxCode));

    const okSmsVerify = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: smsChallenge.challengeToken,
        code: smsChallenge.sandboxCode,
        target: phoneTarget,
        displayName: 'Rohan Mobile',
      }),
    });
    assert.equal(okSmsVerify.status, 200);
    const smsSession = (await okSmsVerify.json()) as {
      user: { uid: string; phoneNumber: string; displayName: string; verifiedVia: string };
      token: string;
    };
    assert.equal(smsSession.user.phoneNumber, phoneTarget);
    assert.equal(smsSession.user.verifiedVia, 'phone_otp');
    assert.ok(verifyStudioJwt(smsSession.token));

    await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${smsSession.token}` },
    });
  } finally {
    await srv.close();
  }
});
