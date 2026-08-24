import React from 'react';
import { useAuth } from '../../context/AuthContext';

export default function Header({ toggleSidebar }) {
  const { user, logout } = useAuth();
  const adminName = user?.username || 'admin';
  const initials = adminName.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'A';

  return (
    <div className="topbar">
      <button className="hamburger" onClick={toggleSidebar}>☰</button>
      <div className="wordmark">ONESMARTER <span>/ 834 CONVERSION PORTAL</span></div>
      <div className="spacer"></div>
      <div className="active-client-badge" id="top-client-badge">
        Client: <b>{user?.clientName || 'ABC Health Plan'}</b>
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
