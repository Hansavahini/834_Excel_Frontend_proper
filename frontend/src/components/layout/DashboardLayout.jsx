import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import { useAuth } from '../../context/AuthContext';

export default function DashboardLayout() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <Header toggleSidebar={() => setSidebarOpen(prev => !prev)} />
      <div className="shell">
        <Sidebar isOpen={sidebarOpen} />
        <main className="main">
          <Outlet />
        </main>
      </div>
    </>
  );
}
