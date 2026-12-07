import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { DiscoveredServer } from '../types';
import { AUTH_CHANGED_EVENT, getAccessToken } from '../lib/api';
import { apiCache } from '../lib/apiCache';

export type NetworkMode = 'lan' | 'internet';

interface NetworkContextType {
  networkMode: NetworkMode;
  setNetworkMode: (mode: NetworkMode) => void;
  lanUrl: string;
  setLanUrl: (url: string) => void;
  internetUrl: string;
  setInternetUrl: (url: string) => void;
  serverUrl: string;
  isConnected: boolean;
  latency: number | null;
  serverTimeOffset: number;
  getServerNow: () => number;
  socket: Socket | null;
  discoveredServers: DiscoveredServer[];
  isScanning: boolean;
  scanForServers: () => void;
  testConnection: (url: string) => Promise<{ success: boolean; latency?: number; error?: string }>;
}

const NetworkContext = createContext<NetworkContextType | undefined>(undefined);

const cleanUrl = (url: string) => {
  let clean = (url || '').trim();
  if (!clean) return '';
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    clean = `http://${clean}`;
  }
  return clean.replace(/\/+$/, '');
};

export const DEFAULT_SERVER_URL = 'https://chaucaojudge.xyz';

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [networkMode, setNetworkModeState] = useState<NetworkMode>(() => {
    return (localStorage.getItem('schooljudge_net_mode') as NetworkMode) || 'lan';
  });

  const [lanUrl, setLanUrlState] = useState<string>(() => {
    const saved = localStorage.getItem('schooljudge_lan_url');
    if (saved) {
      return cleanUrl(saved);
    }

    const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI;

    // In web browser (non-Electron), default to backend port 4000 on Vite dev ports or visited origin in production
    if (!isElectron && typeof window !== 'undefined' && window.location?.origin && window.location.origin.startsWith('http')) {
      const devPorts = ['5173', '5174', '5175'];
      if (devPorts.includes(window.location.port) || import.meta.env?.DEV) {
        return `${window.location.protocol}//${window.location.hostname}:4000`;
      }
      return cleanUrl(window.location.origin);
    }

    return 'http://localhost:4000';
  });

  const [internetUrl, setInternetUrlState] = useState<string>(() => {
    const saved = localStorage.getItem('schooljudge_internet_url');
    if (saved && !saved.includes('truong-abc')) return cleanUrl(saved);
    return DEFAULT_SERVER_URL;
  });

  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [serverTimeOffset, setServerTimeOffset] = useState<number>(0);
  const getServerNow = useCallback(() => Date.now() + serverTimeOffset, [serverTimeOffset]);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  const [discoveredServers, setDiscoveredServers] = useState<DiscoveredServer[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  const serverUrl = cleanUrl(networkMode === 'lan' || !internetUrl ? lanUrl : internetUrl);
  const prevServerUrlRef = useRef<string>(serverUrl);

  // Immediately wipe client RAM cache whenever target serverUrl changes
  useEffect(() => {
    if (prevServerUrlRef.current !== serverUrl) {
      apiCache.clearAll();
      prevServerUrlRef.current = serverUrl;
    }
  }, [serverUrl]);

  const setNetworkMode = (mode: NetworkMode) => {
    setNetworkModeState(mode);
    localStorage.setItem('schooljudge_net_mode', mode);
  };

  const setLanUrl = (url: string) => {
    const cleaned = cleanUrl(url);
    setLanUrlState(cleaned);
    localStorage.setItem('schooljudge_lan_url', cleaned);
  };

  const setInternetUrl = (url: string) => {
    const cleaned = cleanUrl(url);
    setInternetUrlState(cleaned);
    localStorage.setItem('schooljudge_internet_url', cleaned);
  };

  useEffect(() => {
    const handleAuthChanged = () => setAuthVersion(version => version + 1);
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
  }, []);

  const checkLatency = useCallback(async (isCancelled?: () => boolean): Promise<boolean> => {
    try {
      const start = Date.now();
      const res = await fetch(`${serverUrl}/api/ping`, { signal: AbortSignal.timeout(2500) });
      if (isCancelled?.()) return false;
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.toLowerCase().includes('application/json')) {
        let data: any;
        try {
          data = await res.json();
        } catch {
          if (!isCancelled?.()) {
            setIsConnected(false);
            setLatency(null);
          }
          return false;
        }
        if (isCancelled?.()) return true;
        const measured = Date.now() - start;
        // Only trigger state update if latency changed significantly (> 15ms) to avoid re-rendering entire app tree
        setLatency(prev => (prev === null || Math.abs(prev - measured) > 15 ? measured : prev));
        setIsConnected(true);

        // Sync server clock: offset between server now and client Date.now()
        if (data && typeof data.time === 'number') {
          const estimatedServerNow = data.time + Math.round(measured / 2);
          const offset = estimatedServerNow - Date.now();
          setServerTimeOffset(prev => Math.abs(prev - offset) > 500 ? offset : prev);
        }
        return true;
      } else {
        setIsConnected(false);
        setLatency(null);
        return false;
      }
    } catch {
      if (!isCancelled?.()) {
        setIsConnected(false);
        setLatency(null);
      }
      return false;
    }
  }, [serverUrl]);

  // Socket.io connection instance + fast startup reconnect for deferred local Host boot.
  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;
    let startupRetryTimer: ReturnType<typeof setTimeout> | null = null;
    const STARTUP_RETRY_DELAYS = [250, 500, 1000, 2000];

    const clearStartupRetry = () => {
      if (startupRetryTimer !== null) {
        clearTimeout(startupRetryTimer);
        startupRetryTimer = null;
      }
    };

    const accessToken = getAccessToken();
    const newSocket = accessToken ? io(serverUrl, {
      reconnectionDelay: 350,
      reconnectionDelayMax: 3000,
      timeout: 3000,
      auth: { token: accessToken }
    }) : null;

    if (newSocket) {
      newSocket.on('connect', () => {
        clearStartupRetry();
        setSocket(newSocket);
        setIsConnected(true);
        void checkLatency(isCancelled);
      });

      newSocket.on('disconnect', () => {
        setLatency(null);
      });

      newSocket.on('connect_error', () => {
        setSocket(null);
      });

      // Layer 1 Realtime Invalidation: keep client RAM cache coherent with live Socket.IO events
      const socketInvalidationRules: ReadonlyArray<[string[], string[]]> = [
        [
          ['contest:created', 'contest:updated', 'contest:deleted', 'contests:update'],
          ['/api/contests', '/api/problems', '/api/leaderboard', '/api/statistics', '/api/student/virtual-sessions', '/api/virtual'],
        ],
        [
          ['problem:created', 'problem:updated', 'problem:deleted', 'problems:update', 'problems:delete'],
          ['/api/problems', '/api/contests', '/api/roadmap'],
        ],
        [
          ['submission:finished', 'submission:created'],
          ['/api/submissions', '/api/leaderboard', '/api/roadmap', '/api/statistics', '/api/achievements', '/api/transcript'],
        ],
        [
          ['leaderboard:update', 'leaderboard:rating:update'],
          ['/api/leaderboard', '/api/statistics'],
        ],
        [
          ['settings:update'],
          ['/api/settings', '/api/system/status', '/api/diagnostics'],
        ],
        [
          ['user:updated', 'users:update'],
          ['/api/users', '/api/leaderboard', '/api/statistics'],
        ],
        [
          ['class:updated', 'classes:update'],
          ['/api/classes', '/api/users', '/api/contests', '/api/statistics'],
        ],
        [
          ['achievement:unlocked', 'achievements:update'],
          ['/api/achievements', '/api/rewards', '/api/leaderboard'],
        ],
        [
          ['batch:grade:progress'],
          ['/api/submissions', '/api/leaderboard', '/api/statistics'],
        ],
      ];

      for (const [events, prefixes] of socketInvalidationRules) {
        const handler = () => {
          apiCache.invalidateByPrefixes(prefixes);
        };
        for (const eventName of events) {
          newSocket.on(eventName, handler);
        }
      }

      // Realtime school custom theme & policy broadcast (Admin -> all connected clients)
      newSocket.on('theme:school_updated', (data: any) => {
        apiCache.invalidateByPrefixes(['/api/theme']);
        window.dispatchEvent(new CustomEvent('schooljudge:school-theme-updated', { detail: data }));
      });

      // Realtime cross-user Avatar & Codeforces 3D Cosmetics sync (Sidebar, Leaderboard, Arena, LiveMonitor, StudentManager, Transcript)
      newSocket.on('profile:cosmetics_updated', (data: any) => {
        apiCache.invalidateByPrefixes([
          '/api/users',
          '/api/leaderboard',
          '/api/contests',
          '/api/student/transcript',
          '/api/cosmetics'
        ]);
        window.dispatchEvent(new CustomEvent('schooljudge:profile-cosmetics-updated', { detail: data }));
      });

      newSocket.on('cosmetics:config_updated', (data: any) => {
        apiCache.invalidateByPrefixes(['/api/cosmetics', '/api/admin/cosmetics']);
        window.dispatchEvent(new CustomEvent('schooljudge:cosmetics-config-updated', { detail: data }));
      });

      newSocket.on('cosmetics:tickets_granted', (data: any) => {
        apiCache.invalidateByPrefixes(['/api/cosmetics']);
        window.dispatchEvent(new CustomEvent('schooljudge:cosmetics-tickets-granted', { detail: data }));
      });

      // Server-wide Esports Spectacle Broadcasts (Gacha Master/GM/LGM, First Blood, AC Streak)
      newSocket.on('global:spectacle_event', (payload: any) => {
        window.dispatchEvent(new CustomEvent('schooljudge:global-spectacle', { detail: payload }));
      });
    }

    setSocket(newSocket);
    if (serverUrl) {
      window.dispatchEvent(new CustomEvent('schooljudge:server-url-ready', { detail: { serverUrl } }));
    }

    // Run initial ping immediately; if the local Host server is still booting asynchronously,
    // retry quickly with backoff (250ms -> 500ms -> 1000ms -> 2000ms, max 4 retries) instead of waiting 30s.
    const runStartupPing = async (attempt: number) => {
      const ok = await checkLatency(isCancelled);
      if (ok || cancelled) {
        clearStartupRetry();
        return;
      }
      if (attempt < STARTUP_RETRY_DELAYS.length) {
        const delay = STARTUP_RETRY_DELAYS[attempt];
        startupRetryTimer = setTimeout(() => {
          startupRetryTimer = null;
          if (!cancelled) {
            void runStartupPing(attempt + 1);
          }
        }, delay);
      }
    };

    void runStartupPing(0);

    // Relaxed 30s baseline check after startup to prevent CPU/render thrashing
    const pingInterval = setInterval(() => {
      void checkLatency(isCancelled);
    }, 30000);

    return () => {
      cancelled = true;
      clearStartupRetry();
      clearInterval(pingInterval);
      newSocket?.disconnect();
    };
  }, [serverUrl, authVersion, checkLatency]);

  useEffect(() => {
    // Automatically scan for teacher server on startup
    scanForServers();
  }, []);

  const scanForServers = () => {
    setIsScanning(true);
    if ((window as any).electronAPI?.startDiscovery) {
      (window as any).electronAPI.startDiscovery();
      (window as any).electronAPI.onDiscoveredServer((server: DiscoveredServer) => {
        setDiscoveredServers(prev => {
          if (!prev.some(s => s.ip === server.ip && s.port === server.port)) {
            return [...prev, server];
          }
          return prev;
        });

        // If this machine is a client/student in LAN mode and doesn't have teacher IP yet, auto-point to discovered server!
        const currentRole = localStorage.getItem('schooljudge_device_role');
        const currentNetMode = localStorage.getItem('schooljudge_net_mode');
        const storedUrl = localStorage.getItem('schooljudge_lan_url');
        if (currentNetMode !== 'internet' && currentRole !== 'host' && (!storedUrl || storedUrl.includes('localhost') || storedUrl.includes('127.0.0.1'))) {
          const autoUrl = `http://${server.ip}:${server.port}`;
          setLanUrlState(autoUrl);
          localStorage.setItem('schooljudge_lan_url', autoUrl);
        }
      });
    }

    setTimeout(() => {
      setIsScanning(false);
    }, 3500);
  };

  const testConnection = async (target: string): Promise<{ success: boolean; latency?: number; error?: string }> => {
    const connectionErrorMsg = 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra server hoặc địa chỉ IP.';
    const cleaned = cleanUrl(target);
    if (!cleaned) {
      return { success: false, error: connectionErrorMsg };
    }

    try {
      const start = Date.now();
      const res = await fetch(`${cleaned}/api/ping`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        return { success: false, error: `Máy chủ phản hồi mã lỗi ${res.status}` };
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        return { success: false, error: 'Địa chỉ này không phải máy chủ ChauCaoJudge (phản hồi không phải JSON).' };
      }
      try {
        await res.json();
      } catch {
        return { success: false, error: 'Phản hồi từ máy chủ không hợp lệ (JSON lỗi).' };
      }
      return { success: true, latency: Date.now() - start };
    } catch (e: any) {
      const rawMsg = e?.message || '';
      if (
        !rawMsg ||
        rawMsg.includes('Failed to fetch') ||
        rawMsg.includes('NetworkError') ||
        rawMsg.includes('Load failed') ||
        e?.name === 'AbortError' ||
        e?.name === 'TimeoutError'
      ) {
        return { success: false, error: connectionErrorMsg };
      }
      return { success: false, error: rawMsg };
    }
  };

  const contextValue = useMemo(() => ({
    networkMode,
    setNetworkMode,
    lanUrl,
    setLanUrl,
    internetUrl,
    setInternetUrl,
    serverUrl,
    isConnected,
    latency,
    serverTimeOffset,
    getServerNow,
    socket,
    discoveredServers,
    isScanning,
    scanForServers,
    testConnection
  }), [
    networkMode,
    lanUrl,
    internetUrl,
    serverUrl,
    isConnected,
    latency,
    serverTimeOffset,
    getServerNow,
    socket,
    discoveredServers,
    isScanning
  ]);

  return (
    <NetworkContext.Provider value={contextValue}>
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) throw new Error('useNetwork must be used within NetworkProvider');
  return context;
};
