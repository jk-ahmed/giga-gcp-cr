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

import {FormEvent, useState} from 'react';
import '../giga-styles.css';

/** Only allow redirects back into this app. */
function getRedirectTarget(): string {
  const next = new URLSearchParams(window.location.search).get('next') ?? '';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password}),
      });
      if (response.ok) {
        // Full navigation so the new session cookie is used for everything.
        window.location.href = getRedirectTarget();
        return;
      }
      const body = await response.json().catch(() => null);
      setError(body?.error || 'Sign in failed. Please try again.');
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setIsSubmitting(false);
  };

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box' as const,
    padding: '10px 12px',
    marginTop: '6px',
    borderRadius: '8px',
    border: '1px solid var(--border-color)',
    background: 'var(--bg-color)',
    color: 'var(--text-main)',
    fontSize: '1rem',
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-color)',
        padding: '24px',
      }}
    >
      <form
        suppressHydrationWarning
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: '380px',
          background: 'var(--surface-color)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-md)',
          padding: '32px',
          color: 'var(--text-main)',
        }}
      >
        <h1 style={{margin: 0, fontSize: '1.6rem'}}>GIGA</h1>
        <p style={{margin: '4px 0 24px', color: 'var(--text-secondary)'}}>
          Gemini Insights Generation Analysis. Please sign in to continue.
        </p>

        <label style={{display: 'block', marginBottom: '16px'}}>
          User ID
          <input
            type="text"
            name="username"
            autoComplete="username"
            autoFocus
            required
            value={username}
            onChange={e => setUsername(e.target.value)}
            style={inputStyle}
          />
        </label>

        <label style={{display: 'block', marginBottom: '16px'}}>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={e => setPassword(e.target.value)}
            style={inputStyle}
          />
        </label>

        {error && (
          <div
            role="alert"
            style={{color: 'var(--error)', marginBottom: '16px'}}
          >
            {error}
          </div>
        )}

        <button
          suppressHydrationWarning
          type="submit"
          disabled={isSubmitting}
          style={{
            width: '100%',
            padding: '11px',
            borderRadius: '8px',
            border: 'none',
            background: 'var(--primary)',
            color: '#ffffff',
            fontSize: '1rem',
            fontWeight: 600,
            cursor: isSubmitting ? 'default' : 'pointer',
            opacity: isSubmitting ? 0.7 : 1,
          }}
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
