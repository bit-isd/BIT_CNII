import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { api, ApiError, SESSION_EXPIRED_EVENT } from '@/lib/api';
import type { AuthUser } from '@/types';

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  can: (...perms: string[]) => boolean;
  canAny: (...perms: string[]) => boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);
const ME_KEY = ['auth', 'me'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // Public visitors never need a session probe; it starts once an /admin route is visited.
  const onAdmin = useLocation().pathname.startsWith('/admin');
  const me = useQuery({
    enabled: onAdmin,
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api<AuthUser>('/auth/me', { silent401: true });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const setUser = useCallback((u: AuthUser | null) => qc.setQueryData(ME_KEY, u), [qc]);

  useEffect(() => {
    const onExpired = () => {
      qc.setQueryData(ME_KEY, null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'admin' });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [qc]);

  const login = useCallback(
    async (email: string, password: string) => {
      const u = await api<AuthUser>('/auth/login', { method: 'POST', body: { email, password }, silent401: true });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'admin' });
      setUser(u);
      return u;
    },
    [qc, setUser],
  );

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST', silent401: true });
    } catch {
      /* already signed out */
    }
    qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'admin' });
    setUser(null);
  }, [qc, setUser]);

  const value = useMemo<AuthState>(() => {
    const user = me.data ?? null;
    const perms = new Set(user?.permissions ?? []);
    return {
      user,
      loading: me.isLoading,
      can: (...p) => p.every((x) => perms.has(x)),
      canAny: (...p) => p.some((x) => perms.has(x)),
      login,
      logout,
      setUser,
    };
  }, [me.data, me.isLoading, login, logout, setUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export const P = {
  DASHBOARD_VIEW: 'dashboard.view',
  ANALYTICS_VIEW: 'analytics.view',
  PARTICIPANTS_READ: 'participants.read',
  PARTICIPANTS_VIEW_CONTACT: 'participants.view_contact',
  PARTICIPANTS_CREATE: 'participants.create',
  PARTICIPANTS_UPDATE: 'participants.update',
  PARTICIPANTS_DELETE: 'participants.delete',
  PARTICIPANTS_BULK: 'participants.bulk',
  CHECKIN_PERFORM: 'checkin.perform',
  CHECKIN_OVERRIDE: 'checkin.override',
  EXPORTS_RUN: 'exports.run',
  EVENT_MANAGE: 'event.manage',
  CONTENT_MANAGE: 'content.manage',
  AGENDA_MANAGE: 'agenda.manage',
  CATEGORIES_MANAGE: 'categories.manage',
  MATERIALS_MANAGE: 'materials.manage',
  USERS_READ: 'users.read',
  USERS_MANAGE: 'users.manage',
  ROLES_MANAGE: 'roles.manage',
  AUDIT_READ: 'audit.read',
  SYSTEM_SETTINGS: 'system.settings',
} as const;
