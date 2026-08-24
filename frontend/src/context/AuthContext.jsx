import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser && storedUser !== 'undefined' && storedUser !== 'null') {
        setUser(JSON.parse(storedUser));
      }
    } catch (err) {
      console.error('Failed to parse user from localStorage:', err);
      localStorage.removeItem('user');
    } finally {
      setLoading(false);
    }
  }, []);

  const login = async (username, password, role = 'Admin', clientName = 'ABC Health Plan') => {
    try {
      await fetch('/api/users/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      });
    } catch (err) {
      console.warn('Backend session login fallback:', err);
    }

    const newUser = {
      username: username || (role === 'Admin' ? 'admin' : 'client_user'),
      role: role === 'Admin' ? 'Platform Admin' : 'Client User',
      clientName: clientName || 'ABC Health Plan',
      isAdmin: role === 'Admin'
    };
    setUser(newUser);
    try {
      localStorage.setItem('user', JSON.stringify(newUser));
    } catch (err) {
      console.error('Failed to store user in localStorage:', err);
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/users/logout/', { method: 'POST', credentials: 'include' });
    } catch (err) {
      console.warn('Backend logout error:', err);
    }
    setUser(null);
    try {
      localStorage.removeItem('user');
    } catch (err) {
      console.error('Failed to remove user from localStorage:', err);
    }
  };

  if (loading) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
