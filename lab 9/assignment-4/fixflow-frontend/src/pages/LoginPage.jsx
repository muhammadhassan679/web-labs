import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DEMO_USERS = [
  { label: 'Dispatcher', email: 'dispatcher@fixflow.edu' },
  { label: 'Alice (Requester)', email: 'alice@fixflow.edu' },
  { label: 'Bob (Requester)', email: 'bob@fixflow.edu' },
  { label: 'Tech Electrical', email: 'tech.elec@fixflow.edu' },
  { label: 'Tech Plumbing', email: 'tech.plumb@fixflow.edu' },
  { label: 'Tech IT', email: 'tech.it@fixflow.edu' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail) {
    setEmail(demoEmail);
    setPassword('FixFlow123');
    setError('');
  }

  return (
    <div className="auth-wrapper">
      <div className="card">
        <h1>FixFlow Login</h1>
        <p className="muted">Campus Maintenance &amp; Service Dispatch System</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@fixflow.edu"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
            />
          </div>

          <button type="submit" className="btn" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
          New campus member? <Link to="/register">Register as Requester</Link>
        </p>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1rem 0' }} />
        <p className="muted" style={{ marginBottom: '0.4rem' }}>
          Quick-fill seeded demo accounts (password: <code>FixFlow123</code>):
        </p>
        <div className="demo-grid">
          {DEMO_USERS.map((u) => (
            <button
              key={u.email}
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => fillDemo(u.email)}
            >
              {u.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
