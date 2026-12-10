import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  adminApi,
  AdminProfile,
  clearStoredSession,
  getStoredAdmin,
  getStoredTokens,
  setStoredSession,
  SOCKET_URL,
} from '../services/api';

export interface LiveEventEntry {
  id: string;
  event: string;
  payload: Record<string, unknown>;
  receivedAt: string;
}

interface AuthContextValue {
  admin: AdminProfile | null;
  loading: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  socketConnected: boolean;
  liveEvents: LiveEventEntry[];
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasRole: (allowed?: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminProfile | null>(() => getStoredAdmin());
  const [loading, setLoading] = useState<boolean>(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('laso_admin_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEventEntry[]>([]);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('laso_admin_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshProfile = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await adminApi.me();
      setAdmin(profile);
      const { refreshToken } = getStoredTokens();
      setStoredSession(accessToken, refreshToken, profile);
    } catch {
      clearStoredSession();
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
    const onExpired = () => {
      setAdmin(null);
      clearStoredSession();
    };
    window.addEventListener('laso:session-expired', onExpired);
    return () => window.removeEventListener('laso:session-expired', onExpired);
  }, [refreshProfile]);

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!admin || !accessToken) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    const pushEvent = (event: string, payload: Record<string, unknown>) => {
      setLiveEvents((prev) => [
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, event, payload, receivedAt: new Date().toISOString() },
        ...prev.slice(0, 49),
      ]);
      window.dispatchEvent(new CustomEvent('laso:admin-socket', { detail: { event, payload } }));
    };

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('admin:ride_update', (p) => pushEvent('admin:ride_update', p));
    socket.on('admin:parcel_update', (p) => pushEvent('admin:parcel_update', p));
    socket.on('admin:sos_alert', (p) => pushEvent('admin:sos_alert', p));
    socket.on('admin:driver_update', (p) => pushEvent('admin:driver_update', p));
    socket.on('admin:driver_location', (p) => pushEvent('admin:driver_location', p));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [admin]);

  const login = useCallback(async (email: string, password: string, totpCode?: string) => {
    const data = await adminApi.login(email, password, totpCode);
    setStoredSession(data.accessToken, data.refreshToken, data.admin);
    setAdmin(data.admin);
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } catch {
      // Ignore network errors when clearing session locally
    } finally {
      clearStoredSession();
      setAdmin(null);
    }
  }, []);

  const hasRole = useCallback(
    (allowed?: string[]) => {
      if (!allowed || allowed.length === 0) return true;
      if (!admin) return false;
      return admin.role === 'super_admin' || allowed.includes(admin.role);
    },
    [admin],
  );

  return (
    <AuthContext.Provider
      value={{ admin, loading, theme, toggleTheme, socketConnected, liveEvents, login, logout, refreshProfile, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
