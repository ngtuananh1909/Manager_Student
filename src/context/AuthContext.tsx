import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Role } from '../types';
import type { EquippedCosmetics } from '../types/cosmetics';
import { useNetwork } from './NetworkContext';
import { apiFetch, AUTH_CHANGED_EVENT, clearAccessToken, getAccessToken, setAccessToken } from '../lib/api';
import { apiCache } from '../lib/apiCache';

interface AuthResult {
  success: boolean;
  error?: string;
}

export type AuthUser = User & { avatarUrl?: string | null; equippedCosmetics?: EquippedCosmetics };

interface AuthContextType {
  user: AuthUser | null;
  role: Role;
  isFirstRun: boolean;
  isLoading: boolean;
  checkSystemStatus: () => Promise<void>;
  setupFirstAdmin: (data: {
    username: string;
    password: string;
    fullName: string;
    serverName?: string;
    className?: string;
  }) => Promise<AuthResult>;
  login: (username: string, password: string) => Promise<AuthResult>;
  register: (data: { username: string; password: string; fullName: string; className?: string; joinCode?: string }) => Promise<AuthResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const isLocalHostServer = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return url.includes('localhost') || url.includes('127.0.0.1');
  }
};

const readCachedUser = (): AuthUser | null => {
  if (!getAccessToken()) return null;
  try {
    const saved =
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('schooljudge_user') : null) ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('schooljudge_user') : null);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.id && parsed?.username) return parsed;
    }
  } catch {}
  return null;
};

const waitMs = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { serverUrl, socket } = useNetwork();
  const [user, setUser] = useState<AuthUser | null>(() => readCachedUser());
  const [isFirstRun, setIsFirstRun] = useState(false);
  const [isLoading, setIsLoading] = useState(() => !readCachedUser() && !!getAccessToken());
  const role: Role = user?.role === 'host' ? 'host' : 'user';

  const fetchSystemStatus = async (isCancelled?: () => boolean) => {
    const attemptFetch = async (): Promise<boolean> => {
      const res = await apiFetch(`${serverUrl}/api/system/status`, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const data = await res.json();
        if (!isCancelled?.()) {
          setIsFirstRun(!!data.isFirstRun);
        }
        return true;
      }
      return false;
    };

    try {
      await attemptFetch();
    } catch {
      // Local Electron host boots asynchronously via setImmediate; do 1 quick retry while warming up.
      if (isLocalHostServer(serverUrl) && !isCancelled?.()) {
        await waitMs(400);
        if (!isCancelled?.()) {
          try {
            await attemptFetch();
          } catch {
            // The server can still be starting; connection UI reports that state.
          }
        }
      }
    }
  };

  const checkSystemStatus = async () => {
    await fetchSystemStatus();
  };
  // Realtime sync of current user Avatar & Equipped Cosmetics across Sidebar, Studio & Reloads
  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.userId) return;
      setUser((prev) => {
        if (!prev || prev.id !== detail.userId) return prev;
        const nextUser: any = {
          ...prev,
          ...(detail.avatarUrl !== undefined ? { avatarUrl: detail.avatarUrl } : {}),
          ...(detail.equipped !== undefined ? { equippedCosmetics: detail.equipped } : {}),
        };
        try { sessionStorage.setItem('schooljudge_user', JSON.stringify(nextUser)); } catch {}
        try { localStorage.setItem('schooljudge_user', JSON.stringify(nextUser)); } catch {}
        return nextUser;
      });
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;

    const fetchMeWithQuickRetry = async (): Promise<Response> => {
      try {
        return await apiFetch(`${serverUrl}/api/auth/me`, { signal: AbortSignal.timeout(3000) });
      } catch (err) {
        if (cancelled) throw err;
        // 1 fast 400ms retry on transient network error while local Electron host boots asynchronously
        await waitMs(400);
        if (cancelled) throw err;
        return await apiFetch(`${serverUrl}/api/auth/me`, { signal: AbortSignal.timeout(3000) });
      }
    };

    const restore = async () => {
      // Run system status independently in background so it never blocks isLoading/first paint.
      void fetchSystemStatus(isCancelled);

      if (!getAccessToken()) {
        if (!cancelled) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      const cached = readCachedUser();
      if (cached) {
        // Cached user available: show app immediately without spinner while refreshing in background.
        if (!cancelled) {
          setUser(prev => prev || cached);
          setIsLoading(false);
        }
      } else if (!cancelled) {
        setIsLoading(true);
      }

      try {
        const res = await fetchMeWithQuickRetry();
        if (res.ok) {
          const body = await res.json().catch(() => ({}));
          if (!cancelled && getAccessToken()) {
            const resolvedUser = body.user || (body.id ? body : null);
            if (resolvedUser) {
              setUser(resolvedUser);
              try { sessionStorage.setItem('schooljudge_user', JSON.stringify(resolvedUser)); } catch {}
              try { localStorage.setItem('schooljudge_user', JSON.stringify(resolvedUser)); } catch {}
            }
          }
        } else if (res.status === 401 || res.status === 403) {
          // Token is explicitly expired/revoked by server
          clearAccessToken();
          try { sessionStorage.removeItem('schooljudge_user'); } catch {}
          try { localStorage.removeItem('schooljudge_user'); } catch {}
          if (!cancelled) setUser(null);
        } else if (!cancelled && res.status === 404) {
          // Legacy server fallback
          const fallbackUser = readCachedUser();
          if (fallbackUser) setUser(fallbackUser);
        }
      } catch {
        // Network timeout / connection error - retain current cached user if available
        if (!cancelled) {
          const fallbackUser = readCachedUser();
          if (fallbackUser) setUser(prev => prev || fallbackUser);
          if (!getAccessToken()) {
            setUser(null);
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    restore();
    return () => { cancelled = true; };
  }, [serverUrl]);

  useEffect(() => {
    const handleAuthChanged = () => {
      if (!getAccessToken()) setUser(null);
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleLocked = (data: { message?: string }) => {
      alert(data?.message || 'Tài khoản của bạn đã bị khóa bởi giáo viên');
      apiCache.clearAll();
      clearAccessToken();
      try { localStorage.removeItem('schooljudge_user'); } catch {}
      setUser(null);
    };
    const handleStatsUpdated = (payload: { userId?: string; points?: number; streak?: number }) => {
      if (!payload) return;
      setUser(prev => {
        if (!prev) return prev;
        if (payload.userId && payload.userId !== prev.id) return prev;
        const nextUser: User = {
          ...prev,
          ...(payload.points !== undefined ? { points: Number(payload.points) || 0 } : {}),
          ...(payload.streak !== undefined ? { streak: Number(payload.streak) || 0 } : {}),
        };
        try { sessionStorage.setItem('schooljudge_user', JSON.stringify(nextUser)); } catch {}
        try { localStorage.setItem('schooljudge_user', JSON.stringify(nextUser)); } catch {}
        return nextUser;
      });
    };
    const handleWindowStats = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail) handleStatsUpdated(detail);
    };
    socket.on('auth:locked', handleLocked);
    socket.on('user:stats_updated', handleStatsUpdated);
    window.addEventListener('schooljudge:user-stats-updated', handleWindowStats);
    return () => {
      socket.off('auth:locked', handleLocked);
      socket.off('user:stats_updated', handleStatsUpdated);
      window.removeEventListener('schooljudge:user-stats-updated', handleWindowStats);
    };
  }, [socket]);

  const acceptSession = (body: any) => {
    if (!body) return false;
    // Format 1: Modern server response { accessToken: string, user: User }
    if (body.accessToken && body.user) {
      setAccessToken(body.accessToken);
      setUser(body.user);
      try { sessionStorage.setItem('schooljudge_user', JSON.stringify(body.user)); } catch {}
      try { localStorage.setItem('schooljudge_user', JSON.stringify(body.user)); } catch {}
      return true;
    }
    // Format 2: Direct user object with accessToken { accessToken: string, ...userFields }
    if (body.accessToken && body.id && body.username) {
      setAccessToken(body.accessToken);
      const userObj: User = {
        id: body.id,
        username: body.username,
        fullName: body.fullName || body.username,
        role: body.role === 'host' ? 'host' : 'user',
        classId: body.classId || '',
        classes: body.classes || (body.classId ? [body.classId] : []),
        points: body.points || 0,
        streak: body.streak || 0,
        badges: body.badges || [],
        isLocked: !!body.isLocked,
        mustChangePassword: !!body.mustChangePassword
      };
      setUser(userObj);
      try { sessionStorage.setItem('schooljudge_user', JSON.stringify(userObj)); } catch {}
      try { localStorage.setItem('schooljudge_user', JSON.stringify(userObj)); } catch {}
      return true;
    }
    // Format 3: Legacy server response: body IS the user object directly { id, username, role, ... }
    if (body.id && body.username && (body.role || body.classId !== undefined)) {
      const token = `legacy_${body.id}_${Date.now()}`;
      setAccessToken(token);
      const userObj: User = {
        id: body.id,
        username: body.username,
        fullName: body.fullName || body.username,
        role: body.role === 'host' ? 'host' : 'user',
        classId: body.classId || '',
        classes: body.classes || (body.classId ? [body.classId] : []),
        points: body.points || 0,
        streak: body.streak || 0,
        badges: body.badges || [],
        isLocked: !!body.isLocked,
        mustChangePassword: !!body.mustChangePassword
      };
      setUser(userObj);
      try { sessionStorage.setItem('schooljudge_user', JSON.stringify(userObj)); } catch {}
      try { localStorage.setItem('schooljudge_user', JSON.stringify(userObj)); } catch {}
      return true;
    }
    return false;
  };

  const setupFirstAdmin: AuthContextType['setupFirstAdmin'] = async data => {
    try {
      const res = await apiFetch(`${serverUrl}/api/system/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && (body.success || body.user || body.id) && acceptSession(body)) {
        setIsFirstRun(false);
        return { success: true };
      }
      return { success: false, error: body.error || 'Khởi tạo thất bại' };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Không thể kết nối máy chủ' };
    }
  };

  const login = async (username: string, password: string): Promise<AuthResult> => {
    try {
      let device = null;
      if (typeof window !== 'undefined' && (window as any).electronAPI?.getDeviceFingerprint) {
        try {
          device = await (window as any).electronAPI.getDeviceFingerprint();
        } catch (e) {}
      }
      const res = await apiFetch(`${serverUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, device })
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && acceptSession(body)) return { success: true };
      return { success: false, error: body.error || 'Sai tên đăng nhập hoặc mật khẩu' };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Không thể kết nối máy chủ' };
    }
  };

  const register: AuthContextType['register'] = async data => {
    try {
      const res = await apiFetch(`${serverUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && acceptSession(body)) return { success: true };
      return { success: false, error: body.error || 'Không thể tạo tài khoản' };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Không thể kết nối máy chủ' };
    }
  };

  const logout = async () => {
    const token = getAccessToken();
    // Clear local session immediately so logout never hangs when the admin/host server is offline or unreachable.
    apiCache.clearAll();
    clearAccessToken();
    try { sessionStorage.removeItem('schooljudge_user'); } catch {}
    try { sessionStorage.removeItem('schooljudge_device_role'); } catch {}
    try { localStorage.removeItem('schooljudge_user'); } catch {}
    setUser(null);

    if (token && serverUrl) {
      try {
        await fetch(`${serverUrl}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(2000),
        });
      } catch {
        // Local logout has already completed cleanly even if the server is unavailable.
      }
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      role,
      isFirstRun,
      isLoading,
      checkSystemStatus,
      setupFirstAdmin,
      login,
      register,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
