import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('allo_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('allo_token')));
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('allo_dark') === 'true');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('allo_dark', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    const token = localStorage.getItem('allo_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('allo_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        localStorage.removeItem('allo_token');
        localStorage.removeItem('allo_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('allo_token', res.data.token);
    localStorage.setItem('allo_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('allo_token');
    localStorage.removeItem('allo_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, darkMode, setDarkMode }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
