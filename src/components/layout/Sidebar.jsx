import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar({ isOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const activeNav = location.pathname;

  const go = (path) => navigate(path);

  return (
    <nav className={`rail ${isOpen ? 'open' : ''}`}>
      <div className="grp eyebrow">Operations</div>
      <button
        className={`navitem ${activeNav === '/conversion' ? 'on' : ''}`}
        onClick={() => go('/conversion')}
      >
        <span>Conversion</span>
      </button>
      <button
        className={`navitem ${activeNav === '/archive' ? 'on' : ''}`}
        onClick={() => go('/archive')}
      >
        <span>Archive</span>
      </button>
      <button
        className={`navitem ${activeNav === '/member-search' ? 'on' : ''}`}
        onClick={() => go('/member-search')}
      >
        <span>Member Search</span>
      </button>
      <button
        className={`navitem ${activeNav === '/member-changes' ? 'on' : ''}`}
        onClick={() => go('/member-changes')}
      >
        <span>Member Changes</span>
      </button>

      {/* Admin only. The server enforces this too; hiding the link is a
          convenience, not the control. */}
      {user?.isAdmin && (
        <>
          <div className="grp eyebrow" style={{ marginTop: '18px' }}>Administration</div>
          <button
            className={`navitem ${activeNav === '/info' ? 'on' : ''}`}
            onClick={() => go('/info')}
          >
            <span>Info</span>
          </button>
        </>
      )}
    </nav>
  );
}
