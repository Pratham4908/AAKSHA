import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index.js';
import { verifyStudioJwt } from '../src/services/localAuthService.js';
import { getOtpDeliveryCapabilities, setOtpTestTransportForTests } from '../src/services/otpService.js';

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

function extractSessionCookie(res: Response): { cookiePair: string; rawToken: string; headerText: string } {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = /aaksha_session=([^;]+)/.exec(setCookie);
  const rawEncoded = match?.[1] || '';
  const rawToken = decodeURIComponent(rawEncoded);
  return {
    cookiePair: match ? `aaksha_session=${rawEncoded}` : '',
    rawToken,
    headerText: setCookie,
  };
}

test('Server-only auth sets HttpOnly session cookies, rejects unregistered/forged auth, and supports logout cleanly', async () => {
  const srv = await startTestServer();
  const email = `photographer-${Date.now()}@example.com`;
  try {
    // Unregistered login must fail cleanly with 401 (never auto-register)
    const missingLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'secret-password-1' }),
    });
    assert.equal(missingLogin.status, 401);
    assert.equal(extractSessionCookie(missingLogin).cookiePair, '');

    // Register sets HttpOnly cookie and returns user without leaking raw token in body
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Aarav', email, password: 'secret-password-1' }),
    });
    assert.equal(regRes.status, 201);
    const regCookie = extractSessionCookie(regRes);
    assert.ok(regCookie.cookiePair, 'Set-Cookie must include aaksha_session');
    assert.match(regCookie.headerText, /HttpOnly/i);
    assert.ok(verifyStudioJwt(regCookie.rawToken));

    const regData = (await regRes.json()) as {
      user: { uid: string; email: string; displayName: string; provider: string };
      token?: string;
    };
    assert.equal(regData.user.displayName, 'Aarav');
    assert.equal(regData.user.provider, 'local_studio');
    assert.equal(regData.token, undefined);

    // Reject bad password
    const badLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    // Reject forged HS256 cookie token cleanly
    const [h, p] = regCookie.rawToken.split('.');
    const meForgedCookie = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: `aaksha_session=${h}.${p}.forgedsig` },
    });
    assert.equal(meForgedCookie.status, 401);

    // Reject unverified RS256 client-crafted JWT cleanly
    const fakeRsHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const fakeRsPayload = Buffer.from(
      JSON.stringify({ user_id: 'forged-uid', exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    const meForgedRs = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${fakeRsHeader}.${fakeRsPayload}.fakesig` },
    });
    assert.equal(meForgedRs.status, 401);

    // Valid HttpOnly cookie reads /me & updates displayName
    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: regCookie.cookiePair },
    });
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as { user: { uid: string; email: string } };
    assert.equal(meData.user.email, email);

    const patchRes = await fetch(`${srv.baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: regCookie.cookiePair,
      },
      body: JSON.stringify({ displayName: 'Aarav Studio' }),
    });
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as { user: { displayName: string } };
    assert.equal(patchData.user.displayName, 'Aarav Studio');
    const refreshedCookie = extractSessionCookie(patchRes).cookiePair || regCookie.cookiePair;

    // Logout clears cookie
    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: refreshedCookie },
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/i);

    // Re-login returns fresh HttpOnly cookie
    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'secret-password-1' }),
    });
    assert.equal(loginRes.status, 200);
    const loginCookie = extractSessionCookie(loginRes);
    assert.ok(loginCookie.cookiePair);

    // Clean up test account
    const delRes = await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: loginCookie.cookiePair },
    });
    assert.equal(delRes.status, 200);

    // Register + login using Mobile Number (+country code) & password
    const mobileTarget = `+9199${String(Date.now()).slice(-8)}`;
    const mobRegRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Kavya Mobile', identifier: mobileTarget, password: 'mobile-password-1' }),
    });
    assert.equal(mobRegRes.status, 201);
    const mobCookie = extractSessionCookie(mobRegRes);
    assert.ok(mobCookie.cookiePair);

    const mobMeRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: mobCookie.cookiePair },
    });
    assert.equal(mobMeRes.status, 200);
    const mobMe = (await mobMeRes.json()) as { user: { phoneNumber: string; displayName: string } };
    assert.equal(mobMe.user.phoneNumber, mobileTarget);
    assert.equal(mobMe.user.displayName, 'Kavya Mobile');

    const mobBadLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: mobileTarget, password: 'wrong-password' }),
    });
    assert.equal(mobBadLogin.status, 401);

    const mobLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: mobileTarget, password: 'mobile-password-1' }),
    });
    assert.equal(mobLoginRes.status, 200);
    const mobLoginCookie = extractSessionCookie(mobLoginRes);
    assert.ok(mobLoginCookie.cookiePair);

    await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: mobLoginCookie.cookiePair },
    });
  } finally {
    await srv.close();
  }
});

test('Email OTP and Mobile OTP reject unconfigured live delivery with 503 and verify live-delivered challenges with HttpOnly cookies', async () => {
  const srv = await startTestServer();
  const capturedCodes = new Map<string, string>();
  try {
    const methodsRes = await fetch(`${srv.baseUrl}/api/auth/methods`);
    assert.equal(methodsRes.status, 200);
    const methods = (await methodsRes.json()) as {
      password: boolean;
      emailOtp: boolean;
      phoneOtp: boolean;
    };
    assert.equal(methods.password, true);
    assert.equal(typeof methods.emailOtp, 'boolean');
    assert.equal(typeof methods.phoneOtp, 'boolean');

    // Verify TextBee & Fast2SMS keys advertise phoneOtp readiness dynamically
    const prevTextbee = process.env.TEXTBEE_API_KEY;
    const prevFast2Sms = process.env.FAST2SMS_API_KEY;
    try {
      process.env.TEXTBEE_API_KEY = 'tb-test-key';
      assert.equal(getOtpDeliveryCapabilities().phoneOtp, true);
      delete process.env.TEXTBEE_API_KEY;
      process.env.FAST2SMS_API_KEY = 'f2s-test-key';
      assert.equal(getOtpDeliveryCapabilities().phoneOtp, true);
    } finally {
      if (prevTextbee === undefined) delete process.env.TEXTBEE_API_KEY;
      else process.env.TEXTBEE_API_KEY = prevTextbee;
      if (prevFast2Sms === undefined) delete process.env.FAST2SMS_API_KEY;
      else process.env.FAST2SMS_API_KEY = prevFast2Sms;
    }

    // Without live delivery credentials configured, /otp/send returns 503 and never leaks OTP codes
    setOtpTestTransportForTests(null);
    const emailUnconfigured = `unconfigured-${Date.now()}@example.com`;
    const noEmailRes = await fetch(`${srv.baseUrl}/api/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'email', target: emailUnconfigured }),
    });
    assert.equal(noEmailRes.status, 503);
    const noEmailBody = (await noEmailRes.json()) as { error?: string; sandboxCode?: string };
    assert.equal(noEmailBody.sandboxCode, undefined);
    assert.ok(noEmailBody.error);

    // Enable simulated live Email & SMS gateway delivery in-process
    setOtpTestTransportForTests((channel, target, code) => {
      capturedCodes.set(`${channel}:${target}`, code);
      return true;
    });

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
      deliveryMode: string;
    };
    assert.equal(emailChallenge.ok, true);
    assert.equal(emailChallenge.deliveryMode, 'live_email');
    assert.ok(emailChallenge.challengeToken);
    assert.equal(emailChallenge.sandboxCode, undefined);

    const deliveredEmailCode = capturedCodes.get(`email:${emailTarget}`) || '';
    assert.match(deliveredEmailCode, /^\d{6}$/);

    // Wrong OTP code must fail cleanly with 401
    const wrongOtp = deliveredEmailCode === '000000' ? '111111' : '000000';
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

    // Correct Email OTP must succeed & set HttpOnly session cookie
    const okEmailVerify = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: emailChallenge.challengeToken,
        code: deliveredEmailCode,
        target: emailTarget,
        displayName: 'Maya Lens',
      }),
    });
    assert.equal(okEmailVerify.status, 200);
    const emailCookie = extractSessionCookie(okEmailVerify);
    assert.ok(emailCookie.cookiePair);
    assert.match(emailCookie.headerText, /HttpOnly/i);
    assert.ok(verifyStudioJwt(emailCookie.rawToken));

    const emailSession = (await okEmailVerify.json()) as {
      user: { uid: string; email: string; displayName: string; verifiedVia: string };
    };
    assert.equal(emailSession.user.displayName, 'Maya Lens');
    assert.equal(emailSession.user.verifiedVia, 'email_otp');

    // /me succeeds with OTP HttpOnly cookie
    const meEmailRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: emailCookie.cookiePair },
    });
    assert.equal(meEmailRes.status, 200);

    // Replay with the same Email OTP challenge must fail (single-use)
    const replayRes = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: emailChallenge.challengeToken,
        code: deliveredEmailCode,
        target: emailTarget,
      }),
    });
    assert.equal(replayRes.status, 401);

    // Clean up email OTP account
    await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: emailCookie.cookiePair },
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
      deliveryMode: string;
    };
    assert.equal(smsChallenge.deliveryMode, 'live_sms');
    assert.equal(smsChallenge.sandboxCode, undefined);

    const deliveredSmsCode = capturedCodes.get(`phone:${phoneTarget}`) || '';
    assert.match(deliveredSmsCode, /^\d{6}$/);

    const okSmsVerify = await fetch(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: smsChallenge.challengeToken,
        code: deliveredSmsCode,
        target: phoneTarget,
        displayName: 'Rohan Mobile',
      }),
    });
    assert.equal(okSmsVerify.status, 200);
    const smsCookie = extractSessionCookie(okSmsVerify);
    assert.ok(smsCookie.cookiePair);
    assert.match(smsCookie.headerText, /HttpOnly/i);
    assert.ok(verifyStudioJwt(smsCookie.rawToken));

    const smsSession = (await okSmsVerify.json()) as {
      user: { uid: string; phoneNumber: string; displayName: string; verifiedVia: string };
    };
    assert.equal(smsSession.user.phoneNumber, phoneTarget);
    assert.equal(smsSession.user.verifiedVia, 'phone_otp');

    await fetch(`${srv.baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: smsCookie.cookiePair },
    });
  } finally {
    setOtpTestTransportForTests(null);
    await srv.close();
  }
});
