#!/usr/bin/env node
/**
 * Automated end-to-end auth smoke test against the running stack:
 * 1. Signup (/api/v1/auth/register)
 * 2. Login (/api/v1/auth/login) -> receives accessToken + cc_refresh_token cookie
 * 3. Protected route (/api/v1/auth/me) with Bearer accessToken
 * 4. Token refresh (/api/v1/auth/refresh) with cc_refresh_token cookie
 * 5. Protected route (/api/v1/auth/me) with refreshed accessToken
 * 6. Account cleanup (/api/v1/settings/account DELETE)
 */
const BASE = process.env.BASE_URL || "http://localhost:3000/api/v1";

function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exit(1);
  }
}

async function main() {
  const email = `smoke_${Date.now()}@example.com`;
  const password = "SmokeTest!Password123";

  // 1. Signup
  const regRes = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Smoke Test User", email, password }),
  });
  const regBody = await regRes.json();
  assert(regRes.status === 201 && regBody.success, `Signup failed (${regRes.status}): ${JSON.stringify(regBody)}`);
  console.log("1. Signup OK (201)");

  // 2. Login
  const loginRes = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, rememberMe: true }),
  });
  const loginBody = await loginRes.json();
  assert(loginRes.status === 200 && loginBody.data?.accessToken, `Login failed (${loginRes.status}): ${JSON.stringify(loginBody)}`);
  const accessToken1 = loginBody.data.accessToken;
  const setCookie = loginRes.headers.get("set-cookie") || "";
  const cookieMatch = setCookie.match(/cc_refresh_token=([^;]+)/);
  assert(cookieMatch, `Missing cc_refresh_token cookie in Set-Cookie: ${setCookie}`);
  const refreshCookie = `cc_refresh_token=${cookieMatch[1]}`;
  console.log("2. Login OK (200, accessToken + cc_refresh_token cookie)");

  // 3. Protected route (/auth/me)
  const me1Res = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken1}` },
  });
  const me1Body = await me1Res.json();
  assert(me1Res.status === 200 && me1Body.data?.user?.email === email, `Protected /auth/me failed: ${me1Res.status}`);
  console.log("3. Protected /auth/me OK (200)");

  // 4. Refresh token
  const refRes = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { Cookie: refreshCookie },
  });
  const refBody = await refRes.json();
  assert(refRes.status === 200 && refBody.data?.accessToken, `Refresh failed (${refRes.status}): ${JSON.stringify(refBody)}`);
  const accessToken2 = refBody.data.accessToken;
  console.log("4. Refresh OK (200, new accessToken issued)");

  // 5. Protected route with refreshed token
  const me2Res = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken2}` },
  });
  assert(me2Res.status === 200, `Protected /auth/me with refreshed token failed: ${me2Res.status}`);
  console.log("5. Protected /auth/me with refreshed token OK (200)");

  // 6. Cleanup test user
  const delRes = await fetch(`${BASE}/settings/account`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken2}` },
  });
  console.log(`6. Cleanup /settings/account -> ${delRes.status}`);
  console.log("ALL AUTH FLOW CHECKS PASSED.");
}

main().catch((err) => {
  console.error("Auth smoke test error:", err);
  process.exit(1);
});
