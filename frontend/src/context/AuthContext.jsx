import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, sessionsAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('attendance_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('attendance_token') || null);
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState(null);

  // Check auth and fetch active session on mount
  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = localStorage.getItem('attendance_token');
      if (storedToken) {
        try {
          const res = await authAPI.getMe();
          if (res.data.success) {
            setUser(res.data.user);
            localStorage.setItem('attendance_user', JSON.stringify(res.data.user));
          }
        } catch (err) {
          console.error("Failed to restore session:", err);
          logout();
        }
      }
      setLoading(false);
    };

    initializeAuth();
    fetchActiveSession();
  }, []);

  const fetchActiveSession = async () => {
    try {
      const res = await sessionsAPI.getActive();
      if (res.data.success) {
        setActiveSession(res.data.session);
      }
    } catch (err) {
      // Ignored if unauthenticated
    }
  };

  const login = async (username, password) => {
    const res = await authAPI.login({ username, password });
    if (res.data.success) {
      const { token: newToken, user: newUser } = res.data;
      setToken(newToken);
      setUser(newUser);
      localStorage.setItem('attendance_token', newToken);
      localStorage.setItem('attendance_user', JSON.stringify(newUser));
      await fetchActiveSession();
      return { success: true, user: newUser };
    }
    return { success: false, error: res.data.error || 'Login failed' };
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('attendance_token');
    localStorage.removeItem('attendance_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        activeSession,
        setActiveSession,
        fetchActiveSession,
        isAdmin: user?.role === 'admin',
        isStudent: user?.role === 'student',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
