import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { getSelectedClientId, setSelectedClientId } from '../services/api';

/**
 * Session-backed auth.
 *
 * The previous version posted to /api/users/login/, ignored the response, and
 * built the user object from whichever tab was clicked. Every API view in this
 * project runs under IsAuthenticated, so the UI signed you in while every
 * request that followed came back 403. The role is now whatever the server says
 * it is, which also means the Info section cannot be reached by picking the
 * Admin tab with a client account.
 *
 * The same now applies to the client. The list of health plans was hard-coded
 * in the Login screen and the pick was stored in localStorage as a display
 * label; it scoped nothing. The list comes from the server's ClientMembership
 * rows now, and the selected id travels as a header the backend re-checks on
 * every request, so choosing a client the account does not hold gets a refusal
 * rather than someone else's data.
 */

const AuthContext = createContext();

const auth = axios.create({
  baseURL: '/api/users',
  withCredentials: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  headers: { 'Content-Type': 'application/json' }
});

const toUser = (data, selectedClientId) => {
  const clients = Array.isArray(data.clients) ? data.clients : [];
  const requested = clients.find((c) => String(c.id) === String(selectedClientId));
  const active = requested || data.default_client || clients[0] || null;
  return {
    username: data.username,
    displayName: data.display_name || data.username,
    role: data.role || (data.is_admin ? 'Platform Admin' : 'Client User'),
    isAdmin: Boolean(data.is_admin),
    clients,
    clientId: active ? active.id : null,
    clientName: active ? active.name : 'No client assigned'
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      // Only the id is remembered locally, and only as a preference. The server
      // decides whether the account may act for it.
      const storedClientId = getSelectedClientId();

      try {
        const res = await auth.get('/me/');
        if (cancelled) return;
        if (res.data?.authenticated) {
          const restored = toUser(res.data, storedClientId);
          setUser(restored);
          setSelectedClientId(restored.clientId);
          localStorage.setItem('user', JSON.stringify(restored));
        } else {
          localStorage.removeItem('user');
        }
      } catch {
        // Backend unreachable. Stay signed out rather than showing a shell
        // whose every panel will fail to load.
        if (!cancelled) localStorage.removeItem('user');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Throws on failure so the Login screen can show the real reason.
   * `role` is accepted for call-site compatibility but is not trusted.
   */
  const login = async (username, password, role = 'Admin', clientId = null) => {
    // Obtain a csrftoken cookie before the first unsafe request.
    try {
      await auth.get('/csrf/');
    } catch {
      // ensure_csrf_cookie also runs on the login view itself.
    }

    let res;
    try {
      res = await auth.post('/login/', { username, password });
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (err.response?.status === 401) {
        throw new Error(detail || 'Invalid username or password.');
      }
      if (err.response?.status === 403) {
        throw new Error(detail || 'This account is disabled.');
      }
      if (!err.response) {
        throw new Error('Cannot reach the server. Check that the backend is running.');
      }
      throw new Error(detail || 'Sign in failed. Please try again.');
    }

    const newUser = toUser(res.data, clientId);

    if (role === 'Admin' && !newUser.isAdmin) {
      throw new Error('This account does not have administrative access.');
    }

    setUser(newUser);
    setSelectedClientId(newUser.clientId);
    try {
      localStorage.setItem('user', JSON.stringify(newUser));
    } catch (err) {
      console.error('Failed to store user in localStorage:', err);
    }
    return newUser;
  };

  const logout = async () => {
    try {
      await auth.post('/logout/', {});
    } catch (err) {
      console.warn('Backend logout error:', err);
    }
    setUser(null);
    setSelectedClientId(null);
    try {
      localStorage.removeItem('user');
    } catch (err) {
      console.error('Failed to remove user from localStorage:', err);
    }
  };

  if (loading) {
    return null;
  }

  /** Switch the acting client. Refused server-side if the user lacks it. */
  const selectClient = (clientId) => {
    setUser((prev) => {
      if (!prev) return prev;
      const client = (prev.clients || []).find((c) => String(c.id) === String(clientId));
      if (!client) return prev;
      const updated = { ...prev, clientId: client.id, clientName: client.name };
      setSelectedClientId(client.id);
      try {
        localStorage.setItem('user', JSON.stringify(updated));
      } catch {
        // Storage disabled; the header still carries the id for this session.
      }
      return updated;
    });
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, selectClient }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
