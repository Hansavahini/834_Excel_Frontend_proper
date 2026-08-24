import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import Login from '../pages/Login';
import ConversionDashboard from '../pages/ConversionDashboard';
import MemberSearch from '../pages/MemberSearch';
import ArchiveHistory from '../pages/ArchiveHistory';

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route element={<DashboardLayout />}>
        <Route path="/conversion" element={<ConversionDashboard />} />
        <Route path="/archive" element={<ArchiveHistory />} />
        <Route path="/member-search" element={<MemberSearch />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

export default AppRoutes;
