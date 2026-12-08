import { useQuery } from '@tanstack/react-query';
import { api, API_BASE } from '@/lib/api';
import type { Confirmation, FormOptions, PublicEvent, PublicMaterial, Verification } from '@/types';

export const usePublicEvent = () =>
  useQuery({ queryKey: ['public', 'event'], queryFn: () => api<PublicEvent>('/public/events/current'), staleTime: 60_000 });

export const useFormOptions = () =>
  useQuery({ queryKey: ['public', 'options'], queryFn: () => api<FormOptions>('/public/registration/options'), staleTime: 30_000 });

export const usePublicMaterials = () =>
  useQuery({ queryKey: ['public', 'materials'], queryFn: () => api<PublicMaterial[]>('/public/materials'), staleTime: 60_000 });

export const useConfirmation = (token: string | undefined) =>
  useQuery({
    queryKey: ['public', 'confirmation', token],
    queryFn: () => api<Confirmation>(`/public/registration/${encodeURIComponent(token!)}`),
    enabled: !!token,
    retry: (n, e) => (e as { status?: number }).status !== 404 && n < 2,
  });

export const useVerification = (token: string | undefined) =>
  useQuery({
    queryKey: ['public', 'verify', token],
    queryFn: () => api<Verification>(`/public/registration/verify/${encodeURIComponent(token!)}`),
    enabled: !!token,
  });

export const usePrivacyPolicy = () =>
  useQuery({
    queryKey: ['public', 'privacy'],
    queryFn: () => api<{ policy: string; contact: { name: string | null; email: string | null; phone: string | null } }>('/public/privacy-policy'),
  });

export function materialDownloadUrl(id: string) {
  return `${API_BASE}/public/materials/${id}/download`;
}
