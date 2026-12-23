import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(import.meta.env.DEV ? 'admin@allo-ops.example' : '');
  const [password, setPassword] = useState(import.meta.env.DEV ? 'Password@123' : '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoUsers, setDemoUsers] = useState([]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    api
      .get('/auth/demo-users')
      .then((res) => setDemoUsers(res.data.users || []))
      .catch(() => {});
  }, []);

  const signIn = async (loginEmail, loginPassword) => {
    setError('');
    setLoading(true);
    try {
      await login(loginEmail, loginPassword);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    await signIn(email, password);
  };

  return (
    <div className="login-page">
      <div className={`login-card${import.meta.env.DEV ? '' : ' login-card-single'}`}>
        <section className="login-main">
          <div className="login-brand">
            <span className="login-brand-mark" aria-hidden="true">A</span>
            <span>ALLO INNOWARE</span>
          </div>
          <h1 className="login-heading">A clearer view of your operations.</h1>
          <p className="login-description">
            Sign in to stay on top of recurring work, team commitments, and the details that keep things moving.
          </p>

          {error && <div className="login-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit} className="login-form">
            <div>
              <label htmlFor="login-email">Work email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="login-submit">
              {loading ? 'Signing in…' : 'Sign in to workspace'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>

        {import.meta.env.DEV && (
          <aside className="demo-panel">
            <p className="demo-eyebrow">Take a look around</p>
            <h2 className="demo-title">Choose a demo account</h2>
            <p className="demo-description">A few different perspectives, ready to explore.</p>
            <div className="demo-account-list">
              {demoUsers.map((demoUser) => (
                <button
                  type="button"
                  key={demoUser.employeeId}
                  onClick={() => {
                    setEmail(demoUser.email);
                    setPassword('Password@123');
                    signIn(demoUser.email, 'Password@123');
                  }}
                  disabled={loading}
                  className="demo-account"
                >
                  <span>
                    <span className="demo-account-name">{demoUser.name}</span>
                    <span className="demo-account-email">{demoUser.email}</span>
                  </span>
                  <span className="demo-role">{demoUser.role}</span>
                </button>
              ))}
              {demoUsers.length === 0 && (
                <p className="demo-description">Demo accounts are not available right now.</p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
