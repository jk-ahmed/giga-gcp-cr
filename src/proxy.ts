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
import {SESSION_COOKIE, getLoginConfig, verifySessionToken} from './lib/auth';

/**
 * Gates every request (pages, server actions, API routes) behind the login
 * screen when APP_LOGIN_USER and APP_LOGIN_PASSWORD are set; otherwise it does
 * nothing (e.g. when Identity-Aware Proxy is used instead).
 */
export async function proxy(request: NextRequest) {
  const login = getLoginConfig();
  if (!login) {
    return NextResponse.next();
  }

  const {pathname, search} = request.nextUrl;
  const authenticated = await verifySessionToken(
    login,
    request.cookies.get(SESSION_COOKIE)?.value,
  );

  if (pathname === '/login' || pathname === '/api/auth/login') {
    // Already signed in: no need to show the login form again.
    if (authenticated && pathname === '/login') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  if (authenticated) {
    return NextResponse.next();
  }

  // Browser page loads go to the login form; everything else (server actions,
  // fetch calls, API routes) gets a plain 401.
  const wantsPage =
    request.method === 'GET' &&
    !pathname.startsWith('/api/') &&
    (request.headers.get('accept') ?? '').includes('text/html');
  if (wantsPage) {
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.json({error: 'Authentication required'}, {status: 401});
}

export const config = {
  // Skip Next.js static assets and the favicon.
  matcher: ['/((?!_next/|favicon.ico).*)'],
};
