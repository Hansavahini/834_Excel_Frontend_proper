import React, { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * The plan list is no longer hard-coded here.
 *
 * These five names were a fiction: picking one wrote a string to localStorage
 * and changed a label in the header, while every backend query scoped on the
 * user alone. A list the browser invents cannot isolate anything, and a client
 * name the browser sends is not an authorisation. The real list now comes back
 * from /api/users/me/ after sign-in, built from the account's client
 * memberships, and the selection is applied on the next screen.
 */

export default function Login() {
  const [loginType, setLoginType] = useState('admin'); // 'admin' or 'client'
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login, user } = useAuth();
  const navigate = useNavigate();

  if (user) {
    return <Navigate to="/conversion" replace />;
  }

  const handleTabSwitch = (type) => {
    setLoginType(type);
    setErrorMsg('');
    if (type === 'admin') {
      setUsername('admin');
      setPassword('');
    } else {
      setUsername('client@abchealth.com');
      setPassword('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMsg('Please enter both username/email and password.');
      return;
    }
    setErrorMsg('');
    setLoading(true);

    // Real authentication against the Django session endpoint. The markup below
    // is unchanged; only the credential check is no longer simulated, because
    // every API view the dashboard calls requires an authenticated session.
    try {
      // The client is resolved from the account's memberships by the server,
      // so nothing about it is passed from here.
      await login(username, password, loginType === 'admin' ? 'Admin' : 'Client');
      navigate('/conversion');
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed. Please verify your credentials.');
      setLoading(false);
    }
  };

  return (
    <div className="gate" id="gate">
      <div style={{ width: 'min(420px, 100%)' }}>
        {/* Brand */}
        <div className="brand">
          ONESMARTER <em>/ 834</em>
        </div>

        {/* Card Panel */}
        <div className="panel">
          {/* Segmented Login Tabs */}
          <div className="login-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={loginType === 'admin'}
              className={`login-tab ${loginType === 'admin' ? 'active admin' : ''}`}
              onClick={() => handleTabSwitch('admin')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <span>Admin Login</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={loginType === 'client'}
              className={`login-tab ${loginType === 'client' ? 'active client' : ''}`}
              onClick={() => handleTabSwitch('client')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
              <span>Client Login</span>
            </button>
          </div>

          <div className="inner">
            <form onSubmit={handleSubmit}>
              {loginType === 'admin' ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <h1 style={{ margin: 0 }}>Admin Sign In</h1>
                    <span style={{
                      fontSize: '10px',
                      background: '#E6F0F8',
                      color: '#1F568A',
                      padding: '2px 6px',
                      borderRadius: '3px',
                      fontWeight: 700,
                      letterSpacing: '0.05em'
                    }}>
                      ADMIN
                    </span>
                  </div>
                  <p className="h">Sign in to manage, configure mappings, and process EDI 834 files.</p>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <h1 style={{ margin: 0 }}>Client Sign In</h1>
                    <span style={{
                      fontSize: '10px',
                      background: '#E2F0EC',
                      color: '#0E6C5B',
                      padding: '2px 6px',
                      borderRadius: '3px',
                      fontWeight: 700,
                      letterSpacing: '0.05em'
                    }}>
                      CLIENT PORTAL
                    </span>
                  </div>
                  <p className="h">Sign in with your organization account to submit and convert files.</p>
                </>
              )}

              {errorMsg && <div className="err on">{errorMsg}</div>}

              {/* The plan selector lives in the dashboard header now, populated
                  from the account's client memberships once the server has
                  said which ones this account holds. */}

              {/* Username / Email */}
              <div className="field">
                <label htmlFor="u">
                  {loginType === 'admin' ? 'Administrative Username or Email' : 'Client Email or Username'}
                </label>
                <input
                  id="u"
                  type="text"
                  placeholder={loginType === 'admin' ? 'admin' : 'client@abchealth.com'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              {/* Password */}
              <div className="field">
                <label htmlFor="p">Password</label>
                <input
                  id="p"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              <button
                type="submit"
                className="full"
                disabled={loading}
                style={{
                  background: loginType === 'client' ? '#0E6C5B' : '#16202E',
                  transition: 'background 0.2s ease'
                }}
              >
                {loading ? 'Signing In…' : loginType === 'admin' ? 'Sign In as Admin' : 'Sign In as Client'}
              </button>
            </form>
          </div>

          <div className="foot">
            {loginType === 'admin'
              ? 'Access is restricted to authorized OneSmarter administrative staff.'
              : 'Access is scoped to the health plans your account is authorized for.'}
          </div>
        </div>
      </div>
    </div>
  );
}
