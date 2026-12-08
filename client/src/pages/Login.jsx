import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import AuthShell from '../components/AuthShell';
import { Alert, PasswordInput } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  async function signIn(email, password) {
    setError('');
    setBusy(true);
    // The free API host sleeps when idle, so the first request can take a while
    const timer = setTimeout(() => setSlow(true), 4000);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your library account.">
      <Alert>{error}</Alert>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          signIn(form.email, form.password);
        }}
        className="space-y-4"
      >
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" className="input" placeholder="you@example.com"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <PasswordInput id="password" required autoComplete="current-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button className="btn btn-primary h-10 w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {slow && <p className="text-xs text-muted">Waking up the server, this can take up to a minute on the first visit.</p>}
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Don't have an account?{' '}
        <Link to="/register" replace className="font-semibold text-brand hover:underline">Sign up</Link>
      </p>
    </AuthShell>
  );
}
