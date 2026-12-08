import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Range {
  from?: string;
  to?: string;
}

export interface Dashboard {
  kpis: {
    totalRegistered: number;
    registrationsToday: number;
    registrationsThisWeek: number;
    checkedIn: number;
    pendingCheckIns: number;
    checkInRate: number;
    cancelled: number;
    duplicates: number;
    manualRegistrations: number;
    activeAdminUsers: number;
    sectorsRepresented: number;
    lgasRepresented: number;
    organisationsRepresented: number;
  };
  event: { startsAt: string; shortTitle: string; registrationState: string };
  range: { from: string | null; to: string | null; today: string; weekStart: string };
}

export interface Breakdowns {
  trend: { day: string; count: number; cumulative: number }[];
  bySector: { id: string; label: string; count: number; checkedIn: number }[];
  byLga: { id: string; label: string; count: number; checkedIn: number }[];
  byOrganisation: { label: string; count: number; checkedIn: number }[];
  bySource: { source: string; count: number }[];
  checkInByHour: { hour: string; count: number }[];
  statusDistribution: { status: string; count: number }[];
}

export const useDashboard = (r: Range, enabled = true) =>
  useQuery({ queryKey: ['admin', 'dashboard', r], queryFn: () => api<Dashboard>('/admin/dashboard', { query: { ...r } }), enabled, placeholderData: keepPreviousData, refetchInterval: 60_000 });

export const useBreakdowns = (r: Range, enabled = true) =>
  useQuery({ queryKey: ['admin', 'analytics', r], queryFn: () => api<Breakdowns>('/admin/analytics', { query: { ...r } }), enabled, placeholderData: keepPreviousData, refetchInterval: 60_000 });
