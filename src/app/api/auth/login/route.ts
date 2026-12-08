/*Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import {NextRequest, NextResponse} from 'next/server';
import {
  SESSION_COOKIE,
  SESSION_HINT_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  credentialsMatch,
  getLoginConfig,
} from '../../../../lib/auth';
import {clientIpFromForwardedFor} from '../../../../lib/client-ip';

const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const FAILURE_DELAY_MS = 800;

// Per-instance brake against password guessing (Cloud Run may run several).
const failures = new Map<string, {count: number; since: number}>();

function clientKey(request: NextRequest): string {
  return clientIpFromForwardedFor(request.headers.get('x-forwarded-for'));
}

export async function POST(request: NextRequest) {
  const config = getLoginConfig();
  if (!config) {
    return NextResponse.json({error: 'Login is not enabled'}, {status: 404});
  }

  const key = clientKey(request);
  const now = Date.now();
  const record = failures.get(key);
  if (record && now - record.since > FAILURE_WINDOW_MS) {
    failures.delete(key);
  }
  if ((failures.get(key)?.count ?? 0) >= MAX_FAILURES) {
    return NextResponse.json(
      {error: 'Too many attempts. Please try again in a few minutes.'},
      {status: 429},
    );
  }

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === 'string' ? body.username : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!credentialsMatch(config, username, password)) {
    const current = failures.get(key) ?? {count: 0, since: now};
    failures.set(key, {count: current.count + 1, since: current.since});
    await new Promise(resolve => setTimeout(resolve, FAILURE_DELAY_MS));
    return NextResponse.json(
      {error: 'Invalid user ID or password.'},
      {status: 401},
    );
  }

  failures.delete(key);
  const secure =
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https';
  const response = NextResponse.json({ok: true});
  response.cookies.set({
    name: SESSION_COOKIE,
    value: await createSessionToken(config),
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  response.cookies.set({
    name: SESSION_HINT_COOKIE,
    value: '1',
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
