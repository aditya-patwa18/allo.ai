import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import MyTasksPage from './pages/MyTasksPage';
import TasksAndCyclesPage from './pages/TasksAndCyclesPage';
import TeamMonitoringPage from './pages/TeamMonitoringPage';
import ManagerAlertsPage from './pages/ManagerAlertsPage';
import EscalationsPage from './pages/EscalationsPage';
import ReportsPage from './pages/ReportsPage';
import IntegrationsCalendarPage from './pages/IntegrationsCalendarPage';
import SettingsPage from './pages/SettingsPage';
import AgentPage from './pages/AgentPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="my-tasks" element={<MyTasksPage />} />
            <Route path="tasks" element={<TasksAndCyclesPage view="tasks" />} />
            <Route path="cycles" element={<TasksAndCyclesPage view="cycles" />} />
            <Route path="team" element={<TeamMonitoringPage />} />
            <Route path="alerts" element={<ManagerAlertsPage />} />
            <Route path="escalations" element={<EscalationsPage />} />
            <Route path="calendar" element={<IntegrationsCalendarPage mode="calendar" />} />
            <Route path="agent" element={<AgentPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="integrations" element={<IntegrationsCalendarPage mode="integrations" />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
