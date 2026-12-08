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

import {headers} from 'next/headers';
import {clientIpFromForwardedFor} from './client-ip';

/**
 * Usage limits that protect the paid APIs (Gemini, Google Ads) from overuse
 * when the app is public, e.g. during a demo.
 *
 * - per client IP: calls per minute and per hour
 * - global: calls per day
 *
 * Counters live in memory, so they apply per Cloud Run instance; the deploy
 * script caps the number of instances, which bounds the total. All limits can
 * be overridden with environment variables, e.g. RATE_LIMIT_LLM_PER_HOUR=100,
 * and RATE_LIMIT_DISABLED=true turns the limits off (local development).
 */

export type LimitKind = 'llm' | 'image' | 'ads';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const DEFAULT_LIMITS: Record<
  LimitKind,
  {perMinute: number; perHour: number; perDay: number; label: string}
> = {
  llm: {perMinute: 12, perHour: 60, perDay: 600, label: 'AI requests'},
  image: {perMinute: 6, perHour: 20, perDay: 100, label: 'image generations'},
  ads: {
    perMinute: 10,
    perHour: 40,
    perDay: 300,
    label: 'Google Ads keyword requests',
  },
};

/**
 * Thrown when a limit is hit. In production Next.js hides the message of errors
 * thrown from server actions, but passes `digest` to the browser, so the
 * user-facing text travels in the digest (the UI reads it).
 */
export class RateLimitError extends Error {
  digest: string;

  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
    this.digest = `RATE_LIMIT:${message}`;
  }
}

const hits = new Map<string, number[]>();
const dailyCounts = new Map<string, number>();

function readLimit(kind: LimitKind, window: 'MINUTE' | 'HOUR' | 'DAY') {
  const defaults = DEFAULT_LIMITS[kind];
  const fallback = {
    MINUTE: defaults.perMinute,
    HOUR: defaults.perHour,
    DAY: defaults.perDay,
  }[window];
  const raw = process.env[`RATE_LIMIT_${kind.toUpperCase()}_PER_${window}`];
  const parsed = raw === undefined || raw === '' ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

async function getClientIp(): Promise<string> {
  try {
    return clientIpFromForwardedFor((await headers()).get('x-forwarded-for'));
  } catch {
    return 'local';
  }
}

function prune(now: number) {
  for (const [key, times] of hits) {
    const recent = times.filter(t => now - t < HOUR_MS);
    if (recent.length === 0) {
      hits.delete(key);
    } else {
      hits.set(key, recent);
    }
  }
  const today = new Date(now).toISOString().slice(0, 10);
  for (const key of dailyCounts.keys()) {
    if (!key.endsWith(today)) {
      dailyCounts.delete(key);
    }
  }
}

/**
 * Counts one call of the given kind for the current client and throws a
 * RateLimitError if any limit is exceeded. Call it once per user action, before
 * doing any paid work.
 */
export async function enforceRateLimit(kind: LimitKind): Promise<void> {
  if (process.env.RATE_LIMIT_DISABLED === 'true') {
    return;
  }

  const {label} = DEFAULT_LIMITS[kind];
  const perMinute = readLimit(kind, 'MINUTE');
  const perHour = readLimit(kind, 'HOUR');
  const perDay = readLimit(kind, 'DAY');

  const now = Date.now();
  if (hits.size > 1000) {
    prune(now);
  }

  const dayKey = `${kind}:${new Date(now).toISOString().slice(0, 10)}`;
  if ((dailyCounts.get(dayKey) ?? 0) >= perDay) {
    throw new RateLimitError(
      `The daily demo limit for ${label} has been reached. Please try again tomorrow.`,
    );
  }

  const key = `${kind}:${await getClientIp()}`;
  const recent = (hits.get(key) ?? []).filter(t => now - t < HOUR_MS);
  const lastMinute = recent.filter(t => now - t < MINUTE_MS).length;

  if (lastMinute >= perMinute) {
    throw new RateLimitError(
      `Too many ${label} in a short time. Please wait a minute and try again.`,
    );
  }
  if (recent.length >= perHour) {
    const waitMinutes = Math.max(
      1,
      Math.ceil((recent[0] + HOUR_MS - now) / MINUTE_MS),
    );
    throw new RateLimitError(
      `Demo limit reached (${perHour} ${label} per hour). Please try again in about ${waitMinutes} minute(s).`,
    );
  }

  recent.push(now);
  hits.set(key, recent);
  dailyCounts.set(dayKey, (dailyCounts.get(dayKey) ?? 0) + 1);
}
