import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckSquare,
  ListTodo,
  RefreshCw,
  Users,
  Bell,
  AlertOctagon,
  Calendar,
  Terminal,
  BarChart3,
  Plug,
  Settings,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AiAgentWidget from '../components/AiAgentWidget';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['employee', 'manager', 'admin', 'leadership'] },
      { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare, roles: ['employee', 'manager', 'admin'] },
      { to: '/tasks', label: 'All Tasks', icon: ListTodo, roles: ['manager', 'admin', 'leadership'] },
      { to: '/cycles', label: 'Task Cycles', icon: RefreshCw, roles: ['manager', 'admin', 'leadership'] },
    ],
  },
  {
    label: 'Operations & SLA',
    items: [
      { to: '/team', label: 'Team Monitoring', icon: Users, roles: ['manager', 'admin', 'leadership'] },
      { to: '/alerts', label: 'Manager Alerts', icon: Bell, roles: ['manager', 'admin', 'leadership'] },
      { to: '/escalations', label: 'Escalations', icon: AlertOctagon, roles: ['manager', 'admin', 'leadership'] },
      { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['manager', 'admin', 'leadership'] },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/calendar', label: 'Calendar', icon: Calendar, roles: ['employee', 'manager', 'admin', 'leadership'] },
      { to: '/agent', label: 'Assistant', icon: Terminal, roles: ['employee', 'manager', 'admin', 'leadership'] },
      { to: '/integrations', label: 'Integrations', icon: Plug, roles: ['admin', 'manager', 'leadership'] },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
];

export default function DashboardLayout() {
  const { user, logout, darkMode, setDarkMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const allItems = NAV_GROUPS.flatMap((group) => group.items);
  const currentItem = allItems.find((item) => item.to === location.pathname);
  const initials = (user?.name || 'A')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="dashboard-shell">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={closeSidebar} />}

      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">A</div>
            <div>
              <div className="brand-name">Allo Innoware</div>
              <div className="brand-caption">Operations workspace</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setDarkMode(!darkMode)}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="sidebar-theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={closeSidebar} aria-label="Close navigation" className="sidebar-close">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => {
            const visible = group.items.filter((item) => item.roles.includes(user?.role));
            if (visible.length === 0) return null;

            return (
              <div className="nav-group" key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                <div className="nav-items">
                  {visible.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={closeSidebar}
                        className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                      >
                        <Icon aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-profile">
          <div className="profile-avatar" aria-hidden="true">{initials}</div>
          <div className="profile-copy">
            <div className="profile-name">{user?.name}</div>
            <div className="profile-meta">{user?.role} · {user?.employeeId}</div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            title="Sign out"
            aria-label="Sign out"
            className="signout-button"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              onClick={() => setSidebarOpen(true)}
              className="mobile-menu"
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight className="w-3 h-3" aria-hidden="true" />
              <span className="breadcrumb-current">{currentItem?.label || 'Overview'}</span>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="timezone-pill">IST · Asia/Kolkata</span>
            {location.pathname !== '/agent' && (
              <button onClick={() => setAssistantOpen(true)} className="assistant-button">
                <Terminal className="w-3.5 h-3.5" />
                <span>Ask assistant</span>
              </button>
            )}
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      {location.pathname !== '/agent' && (
        <AiAgentWidget externalOpen={assistantOpen} onClose={() => setAssistantOpen(false)} />
      )}
    </div>
  );
}
