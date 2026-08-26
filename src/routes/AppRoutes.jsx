import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import Login from '../pages/Login';
import ConversionDashboard from '../pages/ConversionDashboard';
import MemberSearch from '../pages/MemberSearch';
import MemberChanges from '../pages/MemberChanges';
import MemberInfo from '../pages/MemberInfo';
import ArchiveHistory from '../pages/ArchiveHistory';
import { useAuth } from '../context/AuthContext';

/** Admin-only routes redirect rather than rendering an empty screen. */
const AdminRoute = ({ children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isAdmin) return <Navigate to="/conversion" replace />;
  return children;
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route element={<DashboardLayout />}>
        <Route path="/conversion" element={<ConversionDashboard />} />
        <Route path="/archive" element={<ArchiveHistory />} />
        <Route path="/member-search" element={<MemberSearch />} />
        <Route path="/member-changes" element={<MemberChanges />} />
        <Route
          path="/info"
          element={
            <AdminRoute>
              <MemberInfo />
            </AdminRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

export default AppRoutes;
