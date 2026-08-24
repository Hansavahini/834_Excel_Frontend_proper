import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function Sidebar({ isOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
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
    </nav>
  );
}
