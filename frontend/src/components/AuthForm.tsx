import { useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import { errorMessage } from '../lib/format';
import { useSession } from '../lib/session';
import type { AuthResponse } from '../lib/types';

type AuthMode = 'login' | 'register';

interface AuthFormProps {
  onSignedIn: () => void;
}

export function AuthForm({ onSignedIn }: AuthFormProps) {
  const { signIn } = useSession();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegistering = mode === 'register';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const body = isRegistering ? { name, email, password } : { email, password };
      const auth = await apiFetch<AuthResponse>(`/auth/${mode}`, { method: 'POST', body });
      signIn(auth);
      onSignedIn();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="auth-heading" className="mx-auto w-full max-w-md">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 id="auth-heading" className="font-display text-3xl font-bold tracking-tight">
          {isRegistering ? 'Create your account' : 'Sign in'}
        </h1>
        <p className="mt-2 text-muted">
          {isRegistering ? 'Register to book tickets and manage your bookings.' : 'Welcome back. Sign in to book tickets.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          {isRegistering && (
            <Field id="auth-name" label="Full name" autoComplete="name" value={name} onChange={setName} />
          )}
          <Field
            id="auth-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
          />
          <Field
            id="auth-password"
            label="Password"
            type="password"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            value={password}
            onChange={setPassword}
          />

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {pending ? 'Please wait...' : isRegistering ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(isRegistering ? 'login' : 'register');
            setError(null);
          }}
          className="mt-4 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {isRegistering ? 'Already registered? Sign in' : 'New here? Create an account'}
        </button>
      </div>
    </section>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
}

function Field({ id, label, value, onChange, type = 'text', autoComplete }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        required
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary"
      />
    </div>
  );
}
