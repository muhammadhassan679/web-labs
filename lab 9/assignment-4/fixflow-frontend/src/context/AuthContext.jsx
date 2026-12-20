import { createContext, useContext, useState } from 'react';
import { apiRequest } from '../api/client';

const AuthContext = createContext(null);

const STORAGE_KEY = 'fixflow_auth';

function loadSavedAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { token: null, user: null };
  } catch {
    return { token: null, user: null };
  }
}

export function AuthProvider({ children }) {
  const initial = loadSavedAuth();
  const [token, setToken] = useState(initial.token);
  const [user, setUser] = useState(initial.user);

  async function login(email, password) {
    const result = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    const next = { token: result.accessToken, user: result.user };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setToken(next.token);
    setUser(next.user);
    return result.user;
  }

  async function register(fullName, email, password) {
    return apiRequest('/auth/register', {
      method: 'POST',
      body: { fullName, email, password },
    });
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
