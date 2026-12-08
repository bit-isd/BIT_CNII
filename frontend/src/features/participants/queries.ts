import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiWithMeta, downloadFile } from '@/lib/api';
import type { FormOptions, PageMeta, Participant, ParticipantDetail } from '@/types';

export interface ParticipantFilters {
  q?: string;
  sectorIds?: string[];
  lgaIds?: string[];
  organisationIds?: string[];
  organisation?: string;
  status?: string[];
  source?: string;
  checkedIn?: string;
  from?: string;
  to?: string;
  archived?: string;
}

export interface ListParams extends ParticipantFilters {
  page: number;
  pageSize: number;
  sort: string;
  order: 'asc' | 'desc';
}

export const useParticipants = (p: ListParams) =>
  useQuery({
    queryKey: ['admin', 'participants', p],
    queryFn: () => apiWithMeta<Participant[], PageMeta>('/admin/participants', { query: { ...p } }),
    placeholderData: keepPreviousData,
  });

export const useParticipant = (id: string | undefined) =>
  useQuery({ queryKey: ['admin', 'participant', id], queryFn: () => api<ParticipantDetail>(`/admin/participants/${id}`), enabled: !!id });

/** Admin forms use all options (active only — the API rejects inactive new selections). */
export const useAdminFormOptions = () =>
  useQuery({ queryKey: ['admin', 'form-options'], queryFn: () => api<FormOptions>('/public/registration/options'), staleTime: 30_000 });

export function useInvalidateParticipants() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'participants'] });
    qc.invalidateQueries({ queryKey: ['admin', 'participant'] });
    qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    qc.invalidateQueries({ queryKey: ['admin', 'analytics'] });
  };
}

export function useBulkAction() {
  const invalidate = useInvalidateParticipants();
  return useMutation({
    mutationFn: (b: { ids: string[]; action: string; status?: string }) =>
      api<{ succeeded: number; failed: { id: string; reason: string }[] }>('/admin/participants/bulk', { method: 'POST', body: b }),
    onSettled: invalidate,
  });
}

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export function exportParticipants(format: ExportFormat, filters: ParticipantFilters & { ids?: string[] }, report: 'participants' | 'checkins' = 'participants') {
  const body: Record<string, unknown> = { format, report };
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    body[k] = k === 'checkedIn' ? v === 'true' : v;
  }
  return downloadFile('/admin/exports/participants', { method: 'POST', body }, `participants.${format}`);
}
