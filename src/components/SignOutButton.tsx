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

'use client';

import {useEffect, useState} from 'react';
import {SESSION_HINT_COOKIE} from '../lib/auth-constants';

/**
 * Small "Sign out" link shown only while a login-screen session exists. The
 * session itself is an HttpOnly cookie, so the UI checks a harmless hint
 * cookie instead.
 */
export default function SignOutButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(
      document.cookie
        .split('; ')
        .some(cookie => cookie === `${SESSION_HINT_COOKIE}=1`),
    );
  }, []);

  if (!visible) {
    return null;
  }

  const signOut = async () => {
    await fetch('/api/auth/logout', {method: 'POST'});
    window.location.href = '/login';
  };

  return (
    <button
      type="button"
      onClick={signOut}
      style={{
        position: 'fixed',
        bottom: '12px',
        left: '12px',
        zIndex: 50,
        padding: '4px 10px',
        fontSize: '0.75rem',
        borderRadius: '6px',
        border: '1px solid var(--border-color)',
        background: 'var(--surface-color)',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
      }}
    >
      Sign out
    </button>
  );
}
