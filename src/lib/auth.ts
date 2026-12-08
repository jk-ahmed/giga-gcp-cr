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

/**
 * Optional login screen for the whole app. It is enabled only when both
 * APP_LOGIN_USER and APP_LOGIN_PASSWORD are set (e.g. when the service is
 * deployed with --allow-unauthenticated instead of Identity-Aware Proxy).
 *
 * After a successful login a signed, HttpOnly session cookie is issued. The
 * signature key is derived from the password, so changing the password signs
 * everybody out. Only Web Crypto is used so this works in the proxy as well as
 * in route handlers.
 */

import {
  SESSION_COOKIE,
  SESSION_HINT_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from './auth-constants';

export {SESSION_COOKIE, SESSION_HINT_COOKIE, SESSION_MAX_AGE_SECONDS};

export interface LoginConfig {
  user: string;
  password: string;
}

export function getLoginConfig(): LoginConfig | null {
  const user = process.env.APP_LOGIN_USER;
  const password = process.env.APP_LOGIN_PASSWORD;
  return user && password ? {user, password} : null;
}

/** Compares two strings without leaking where they differ. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** User ids are compared case-insensitively (they are e-mail addresses). */
export function credentialsMatch(
  config: LoginConfig,
  user: string,
  password: string,
): boolean {
  // Evaluate both so the timing does not reveal which one was wrong.
  const userOk = safeEqual(user.trim().toLowerCase(), config.user.toLowerCase());
  const passwordOk = safeEqual(password, config.password);
  return userOk && passwordOk;
}

async function sign(config: LoginConfig, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`${config.password}:giga-session`),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payload),
  );
  return Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Creates a token of the form `<expiry-ms>.<hmac>`. */
export async function createSessionToken(config: LoginConfig): Promise<string> {
  const expires = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const signature = await sign(config, `${config.user.toLowerCase()}.${expires}`);
  return `${expires}.${signature}`;
}

export async function verifySessionToken(
  config: LoginConfig,
  token: string | undefined,
): Promise<boolean> {
  if (!token) {
    return false;
  }
  const [expiresRaw, signature] = token.split('.');
  const expires = Number(expiresRaw);
  if (!signature || !Number.isFinite(expires) || expires < Date.now()) {
    return false;
  }
  const expected = await sign(config, `${config.user.toLowerCase()}.${expires}`);
  return safeEqual(signature, expected);
}
