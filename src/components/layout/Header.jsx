import React from 'react';
import { useAuth } from '../../context/AuthContext';

export default function Header({ toggleSidebar }) {
  const { user, logout, selectClient } = useAuth();
  const clients = user?.clients || [];
  const adminName = user?.username || 'admin';
  const initials = adminName.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'A';

  return (
    <div className="topbar">
      <button className="hamburger" onClick={toggleSidebar}>☰</button>
      <div className="wordmark">ONESMARTER <span>/ 834 CONVERSION PORTAL</span></div>
      <div className="spacer"></div>
      {/* The plan the session is acting for. Every request carries this id and
          the backend re-checks it against the account's memberships, so the
          selector narrows what is visible rather than merely labelling it. */}
      <div className="active-client-badge" id="top-client-badge">
        {clients.length > 1 ? (
          <>
            Client:{' '}
            <select
              value={user?.clientId ?? ''}
              onChange={(e) => selectClient(e.target.value)}
              aria-label="Active client"
              style={{
                background: 'transparent',
                border: 'none',
                font: 'inherit',
                fontWeight: 700,
                color: 'inherit',
                cursor: 'pointer'
              }}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </>
        ) : (
          <>Client: <b>{user?.clientName || 'No client assigned'}</b></>
        )}
      </div>
      <div className="env env-ok" id="env">Live · Database Connected</div>
      <div className="me">
        <div className="av">{initials}</div>
        <div>
          <div>{adminName}</div>
          <div className="role">{user?.role || 'Platform Admin'}</div>
        </div>
      </div>
      <button className="signout" id="signout" onClick={logout}>Sign Out</button>
    </div>
  );
}
