import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { adminApi, extractErrorMessage } from '../services/api';
import { useToast } from '../components/UiPrimitives';

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresMfa, setRequiresMfa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryRequested, setRecoveryRequested] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password, totpCode.trim() || undefined);
      notify('Signed in to LaSO Operations Console');
      navigate('/');
    } catch (err) {
      const msg = extractErrorMessage(err);
      if (msg.toLowerCase().includes('mfa')) {
        setRequiresMfa(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.requestRecovery(email.trim());
      setRecoveryRequested(true);
      notify(res.devRecoveryToken ? `Recovery token issued (dev): ${res.devRecoveryToken}` : 'Recovery instructions dispatched.');
      if (res.devRecoveryToken) setRecoveryToken(res.devRecoveryToken);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await adminApi.confirmRecovery(recoveryToken.trim(), newPassword);
      notify('Administrator password reset cleanly. Sign in now.');
      setRecoveryMode(false);
      setRecoveryRequested(false);
      setPassword('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <img src="/laso-logo.png" alt="LaSO" style={{ width: 42, height: 42, borderRadius: 10 }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 19, color: '#0b2b57' }}>LaSO Admin Portal</h1>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Operations, Fleet & Financial Console</div>
          </div>
        </div>

        {error && (
          <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: '9px 12px', borderRadius: 8, marginBottom: 14, fontSize: 13 }}>
            {error}
          </div>
        )}

        {!recoveryMode ? (
          <form onSubmit={handleLogin}>
            <div className="form-field">
              <label className="form-label" htmlFor="admin-email">
                Administrator Email
              </label>
              <input
                id="admin-email"
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@laso.bt"
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="admin-password">
                Password
              </label>
              <input
                id="admin-password"
                className="input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </div>
            {(requiresMfa || totpCode) && (
              <div className="form-field">
                <label className="form-label" htmlFor="admin-totp">
                  MFA 6-Digit Code
                </label>
                <input
                  id="admin-totp"
                  className="input"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  maxLength={8}
                />
              </div>
            )}
            <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '10px 14px' }} disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, fontSize: 12 }}>
              <button type="button" className="btn btn-sm" onClick={() => setRequiresMfa((v) => !v)}>
                {requiresMfa ? 'Hide MFA Field' : 'Enter MFA Code'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setRecoveryMode(true)}>
                Forgot Password?
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={recoveryRequested ? handleConfirmRecovery : handleRequestRecovery}>
            <div className="form-field">
              <label className="form-label">Administrator Email</label>
              <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {recoveryRequested && (
              <>
                <div className="form-field">
                  <label className="form-label">Recovery Token</label>
                  <input className="input" required value={recoveryToken} onChange={(e) => setRecoveryToken(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label">New Password (min 12 chars)</label>
                  <input className="input" type="password" minLength={12} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
              </>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading}>
                {recoveryRequested ? 'Reset Password' : 'Send Recovery Token'}
              </button>
              <button type="button" className="btn" onClick={() => setRecoveryMode(false)}>
                Back
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
