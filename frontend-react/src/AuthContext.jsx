import React, { createContext, useContext, useState, useEffect } from 'react';
import { API } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('aijudge_token'));
  const [loading, setLoading] = useState(!!localStorage.getItem('aijudge_token'));

  useEffect(() => {
    if (token) {
      API.me(token)
        .then(u => { setUser(u); setLoading(false); })
        .catch(() => { logout(); setLoading(false); });
    }
  }, []);

  const login = async (username, password) => {
    const data = await API.login(username, password);
    localStorage.setItem('aijudge_token', data.access_token);
    setToken(data.access_token);
    setUser({ username: data.username, is_admin: data.is_admin });
    return data;
  };

  const register = async (username, email, password) => {
    return API.register(username, email, password);
  };

  const logout = () => {
    localStorage.removeItem('aijudge_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
