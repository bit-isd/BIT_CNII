import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ArrowLeft, ExternalLink, Pencil, Save, UserCheck, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input, Label, NativeSelect, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { P, useAuth } from '@/features/auth/auth';
import { useAdminFormOptions, useInvalidateParticipants, useParticipant } from '@/features/participants/queries';
import { RegistrationFields } from '@/features/registration/RegistrationFields';
import { registrationBase, requireOrganisation, toPayload, type RegistrationForm } from '@/features/registration/schema';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, ApiError, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { Participant, ParticipantDetail } from '@/types';
import { StatusBadge } from './ParticipantsPage';

/** Admin form = public schema minus the privacy checkbox, plus notes / status. */
const adminBase = registrationBase.extend({
  privacyAccepted: z.boolean().optional(),
  adminNotes: z.string().max(2000).optional(),
  status: z.enum(['REGISTERED', 'CANCELLED', 'DUPLICATE']).optional(),
});
const adminSchema = adminBase.superRefine(requireOrganisation);
/** When contact details are masked for the user's role they are shown read-only and not validated/sent. */
const maskedSchema = adminBase.extend({ phone: z.string().optional(), email: z.string().optional() }).superRefine(requireOrganisation);
type AdminForm = z.infer<typeof adminSchema> & RegistrationForm;

function toForm(p: ParticipantDetail): AdminForm {
  return {
    titleId: p.titleId ?? '',
    titleOther: p.titleOther ?? '',
    firstName: p.firstName,
    middleName: p.middleName ?? '',
    lastName: p.lastName,
    designation: p.designation,
    email: p.email ?? '',
    phone: p.phone ?? '',
    sectorId: p.sectorId,
    sectorOther: p.sectorOther ?? '',
    organisationId: p.organisationId ?? '',
    organisationName: p.organisationName,
    lgaId: p.lgaId,
    privacyAccepted: true,
    adminNotes: p.adminNotes ?? '',
    status: p.status,
  };
}

function useApplyServerErrors(setError: (k: never, e: { type: string; message: string }) => void) {
  return (e: unknown) => {
    if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) setError(k as never, { type: 'server', message: m });
  };
}

export function ParticipantFormPage() {
  const navigate = useNavigate();
  const options = useAdminFormOptions();
  const invalidate = useInvalidateParticipants();
  const [dupId, setDupId] = useState<string | null>(null);
  const form = useForm<AdminForm>({
    resolver: zodResolver(adminSchema) as never,
    mode: 'onTouched',
    defaultValues: { privacyAccepted: true, titleId: '', organisationId: '', email: '', middleName: '', adminNotes: '' } as AdminForm,
  });
  const applyErrors = useApplyServerErrors(form.setError as never);
  const create = useMutation({
    mutationFn: ({ v, allowDuplicate }: { v: AdminForm; allowDuplicate?: boolean }) => {
      const body = toPayload(v);
      delete body.privacyAccepted;
      delete body.status;
      return api<Participant>('/admin/participants', { method: 'POST', body: { ...body, allowDuplicate } });
    },
    onSuccess: (p) => {
      invalidate();
      toast.success(`Registered ${p.fullName} — ${p.registrationNumber}`);
      navigate(`/admin/participants/${p.id}`);
    },
    onError: (e) => {
      applyErrors(e);
      if (e instanceof ApiError && e.code === 'DUPLICATE_REGISTRATION') setDupId((e.details?.duplicateId as string) ?? null);
      toast.error(errorMessage(e));
    },
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Register participant" description="Manual registration (e.g. walk-ins or assisted registration). Works even when public registration is closed." actions={<Button variant="ghost" asChild><Link to="/admin/participants"><ArrowLeft /> Back</Link></Button>} />
      <Card className="p-5 sm:p-6">
        {!options.data ? <Skeleton className="h-96" /> : (
          <form className="space-y-6" noValidate onSubmit={form.handleSubmit((v) => create.mutate({ v }))} aria-label="Manual registration form">
            <RegistrationFields options={options.data} register={form.register} control={form.control} errors={form.formState.errors} watch={form.watch} setValue={form.setValue} />
            <Field label="Internal notes" htmlFor="adminNotes" hint="Visible to administrators only.">
              <Textarea id="adminNotes" rows={3} {...form.register('adminNotes')} />
            </Field>
            {create.error instanceof ApiError && create.error.code === 'DUPLICATE_REGISTRATION' && (
              <div className="rounded-md border border-warning/40 bg-warning/10 p-4 text-sm" role="alert">
                <p className="font-semibold">Possible duplicate</p>
                <p className="mt-1">{create.error.message}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {dupId && <Button size="sm" variant="outline" asChild><Link to={`/admin/participants/${dupId}`}>Open existing record</Link></Button>}
                  <Button size="sm" variant="secondary" type="button" onClick={() => create.mutate({ v: form.getValues(), allowDuplicate: true })}>Create a separate record anyway</Button>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 border-t pt-4">
              <Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
              <Button type="submit" loading={create.isPending} data-testid="admin-register-submit"><Save /> Register</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children || '—'}</dd>
    </div>
  );
}

export function ParticipantDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const confirm = useConfirm();
  const invalidate = useInvalidateParticipants();
  const q = useParticipant(id);
  const p = q.data;
  const options = useAdminFormOptions();
  const [editing, setEditing] = useState(false);
  const [dupOf, setDupOf] = useState('');

  const form = useForm<AdminForm>({ resolver: zodResolver(p?.contactMasked ? maskedSchema : adminSchema) as never, mode: 'onTouched' });
  const applyErrors = useApplyServerErrors(form.setError as never);
  useEffect(() => { if (p && editing) form.reset(toForm(p)); }, [p, editing, form]);

  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => invalidate(),
  });
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await run.mutateAsync(fn);
      toast.success(ok);
      return true;
    } catch (e) {
      applyErrors(e);
      toast.error(errorMessage(e));
      return false;
    }
  };

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (!p) return <p className="py-20 text-center text-muted-foreground">{q.error ? errorMessage(q.error) : 'Participant not found.'}</p>;

  const save = form.handleSubmit(async (v) => {
    const body = toPayload(v) as Record<string, unknown>;
    delete body.privacyAccepted;
    // Explicitly clear optional fields that were emptied.
    for (const k of ['middleName', 'email', 'titleId', 'organisationId', 'adminNotes'] as const) if (!v[k]) body[k] = null;
    if (p.contactMasked) { delete body.email; delete body.phone; }
    if (await act(() => api(`/admin/participants/${p.id}`, { method: 'PATCH', body }), 'Participant updated')) setEditing(false);
  });

  const checkIn = async (override = false) => {
    await act(() => api('/admin/check-ins', { method: 'POST', body: { participantId: p.id, method: 'MANUAL', override } }), 'Checked in');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={[p.title, p.fullName].filter(Boolean).join(' ')}
        description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono font-semibold text-foreground">{p.registrationNumber}</span><StatusBadge p={p} />{p.checkedIn ? <Badge variant="gold">Checked in</Badge> : <Badge variant="outline">Not checked in</Badge>}<Badge variant="muted">{p.source === 'ADMIN' ? 'Manual' : 'Public form'}</Badge></span>}
        actions={<Button variant="ghost" asChild><Link to="/admin/participants"><ArrowLeft /> All participants</Link></Button>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{editing ? 'Edit registration' : 'Registration details'}</CardTitle>
            {!editing && can(P.PARTICIPANTS_UPDATE) && !p.deletedAt && <Button size="sm" variant="outline" onClick={() => setEditing(true)} data-testid="edit-participant"><Pencil /> Edit</Button>}
          </CardHeader>
          <CardContent>
            {editing && options.data ? (
              <form className="space-y-6" noValidate onSubmit={save}>
                <RegistrationFields options={options.data} register={form.register} control={form.control} errors={form.formState.errors} watch={form.watch} setValue={form.setValue} contactReadOnly={p.contactMasked} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Status" htmlFor="status">
                    <NativeSelect id="status" {...form.register('status')}><option value="REGISTERED">Registered</option><option value="CANCELLED">Cancelled</option><option value="DUPLICATE">Duplicate</option></NativeSelect>
                  </Field>
                </div>
                <Field label="Internal notes" htmlFor="adminNotes"><Textarea id="adminNotes" rows={3} {...form.register('adminNotes')} /></Field>
                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                  <Button type="submit" loading={run.isPending} data-testid="save-participant"><Save /> Save changes</Button>
                </div>
              </form>
            ) : (
              <dl className="divide-y">
                <Detail label="Full name">{[p.title, p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')}</Detail>
                <Detail label="Designation">{p.designation}</Detail>
                <Detail label="Organisation">{p.organisationName}{!p.organisationId && <Badge variant="outline" className="ml-2">not in list</Badge>}</Detail>
                <Detail label="Sector">{p.sector?.label}</Detail>
                <Detail label="LGA">{p.lga?.label}</Detail>
                <Detail label="Email">{p.email}</Detail>
                <Detail label="Phone / WhatsApp">{p.phone}{p.contactMasked && <span className="ml-2 text-xs text-muted-foreground">(masked for your role)</span>}</Detail>
                <Detail label="Registered">{formatDateTime(p.createdAt)}{p.createdBy && ` by ${p.createdBy.fullName}`}</Detail>
                <Detail label="Last updated">{formatDateTime(p.updatedAt)}{p.updatedBy && ` by ${p.updatedBy.fullName}`}</Detail>
                {p.duplicateOfId && <Detail label="Duplicate of"><Link className="text-primary underline" to={`/admin/participants/${p.duplicateOfId}`}>Open original record</Link></Detail>}
                {p.deletedAt && <Detail label="Archived">{formatDateTime(p.deletedAt)}</Detail>}
                <Detail label="Internal notes"><span className="whitespace-pre-wrap">{p.adminNotes}</span></Detail>
              </dl>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {can(P.CHECKIN_PERFORM) && !p.deletedAt && !p.checkedIn && (
                <Button className="w-full" onClick={() => void checkIn(p.status !== 'REGISTERED')} disabled={p.status !== 'REGISTERED' && !can(P.CHECKIN_OVERRIDE)} data-testid="detail-check-in"><UserCheck /> {p.status !== 'REGISTERED' ? 'Check in (override)' : 'Check in'}</Button>
              )}
              {can(P.CHECKIN_OVERRIDE) && p.checkedIn && (
                <Button className="w-full" variant="outline" onClick={async () => { if (await confirm({ title: 'Undo check-in?', description: 'The participant will be marked as not checked in. This is recorded in the audit log.', confirmLabel: 'Undo check-in' })) await act(() => api(`/admin/check-ins/${p.id}/undo`, { method: 'POST' }), 'Check-in undone'); }}><Undo2 /> Undo check-in</Button>
              )}
              {p.badgeUrl && <Button className="w-full" variant="outline" asChild><a href={p.badgeUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open badge</a></Button>}
              {can(P.PARTICIPANTS_DELETE) && (p.deletedAt ? (
                <Button className="w-full" variant="outline" onClick={() => void act(() => api(`/admin/participants/${p.id}/restore`, { method: 'POST' }), 'Participant restored')}><ArchiveRestore /> Restore</Button>
              ) : (
                <Button className="w-full" variant="outline" onClick={async () => { if (await confirm({ title: 'Archive this registration?', description: 'Archived records are hidden from lists, exports and check-in but kept for audit. They can be restored.', destructive: true, confirmLabel: 'Archive' })) await act(() => api(`/admin/participants/${p.id}`, { method: 'DELETE' }), 'Participant archived'); }}><Archive /> Archive</Button>
              ))}
              {can(P.PARTICIPANTS_UPDATE) && !p.deletedAt && p.status !== 'DUPLICATE' && (
                <div className="space-y-1 border-t pt-3">
                  <Label htmlFor="dupOf">Mark as duplicate of (registration number or record ID)</Label>
                  <div className="flex gap-2">
                    <Input id="dupOf" value={dupOf} onChange={(e) => setDupOf(e.target.value)} placeholder="BITCNII26-000123" className="h-9" />
                    <Button size="sm" variant="secondary" disabled={!dupOf.trim()} onClick={async () => {
                      const v = dupOf.trim();
                      let target = v;
                      if (!/^[0-9a-f-]{36}$/i.test(v)) {
                        const found = await api<Participant[]>('/admin/participants', { query: { q: v, pageSize: 5, archived: 'include' } }).catch(() => []);
                        const match = found.find((f) => f.registrationNumber.toUpperCase() === v.toUpperCase());
                        if (!match) { toast.error('No participant with that registration number.'); return; }
                        target = match.id;
                      }
                      if (await act(() => api(`/admin/participants/${p.id}/mark-duplicate`, { method: 'POST', body: { duplicateOfId: target } }), 'Marked as duplicate')) setDupOf('');
                    }}>Mark</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Check-in history</CardTitle></CardHeader>
            <CardContent>
              {p.checkInHistory.length === 0 ? <p className="text-sm text-muted-foreground">No check-in activity.</p> : (
                <ol className="space-y-2 text-sm">
                  {p.checkInHistory.map((h) => (
                    <li key={h.id} className="rounded-md border p-2">
                      <p className="font-medium">{h.action.replace(/_/g, ' ').toLowerCase()} <span className="text-xs text-muted-foreground">({h.method.toLowerCase()})</span></p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(h.createdAt)}{h.performedBy && ` · ${h.performedBy.fullName}`}</p>
                      {h.note && <p className="mt-1 text-xs">{h.note}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
