import { Fragment, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, KeyRound, Lock, Pencil, Plus, Save, ShieldCheck, Trash2, Unlock, UserX, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Label, NativeSelect, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, DialogContent, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { P, useAuth } from '@/features/auth/auth';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, apiWithMeta, ApiError, errorMessage } from '@/lib/api';
import { cn, formatDateTime } from '@/lib/utils';
import type { AdminUser, AuditEntry, PageMeta, Permission, Role } from '@/types';

function LinkNotice({ link, emailed, onClose }: { link: string | null; emailed: boolean; onClose: () => void }) {
  return (
    <Dialog open={!!link} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Password link created" description={emailed ? 'The link has also been emailed to the user.' : 'Email is not configured, so share this single-use link with the user through a secure channel.'}>
        <div className="space-y-3">
          <Input readOnly value={link ?? ''} onFocus={(e) => e.target.select()} aria-label="Password link" className="font-mono text-xs" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(link ?? ''); toast.success('Copied'); }}><Copy /> Copy</Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────────── Users ───────────────────────────── */

interface UserForm { email: string; fullName: string; phone: string; roleIds: string[]; isActive: boolean }

function UserDialog({ user, roles, open, onClose, onLink }: { user: AdminUser | null; roles: Role[]; open: boolean; onClose: () => void; onLink: (l: string, emailed: boolean) => void }) {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const form = useForm<UserForm>();
  useEffect(() => { if (open) form.reset(user ? { email: user.email, fullName: user.fullName, phone: user.phone ?? '', roleIds: user.roles.map((r) => r.id), isActive: user.isActive } : { email: '', fullName: '', phone: '', roleIds: [], isActive: true }); }, [open, user, form]);
  const save = useMutation({
    mutationFn: (v: UserForm) => user
      ? api(`/admin/users/${user.id}`, { method: 'PATCH', body: { fullName: v.fullName, phone: v.phone, roleIds: v.roleIds } })
      : api<{ setupLink: string | null; emailed: boolean }>('/admin/users', { method: 'POST', body: { email: v.email, fullName: v.fullName, phone: v.phone, roleIds: v.roleIds } }),
    onSuccess: (r) => {
      toast.success(user ? 'User updated' : 'User created');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      onClose();
      const res = r as { setupLink?: string | null; emailed?: boolean } | undefined;
      if (!user && res?.setupLink) onLink(res.setupLink, !!res.emailed);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) form.setError(k as keyof UserForm, { message: m });
      toast.error(errorMessage(e));
    },
  });
  const selected = form.watch('roleIds') ?? [];
  const assignable = roles.filter((r) => !r.isSuperAdmin || me?.isSuperAdmin);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={user ? 'Edit user' : 'Add admin user'} description={user ? undefined : 'The user receives a single-use link (valid 72 hours) to set their own password.'}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <Field label="Email" htmlFor="u-email" required error={form.formState.errors.email?.message}><Input id="u-email" type="email" readOnly={!!user} {...form.register('email', { required: 'Required' })} /></Field>
          <Field label="Full name" htmlFor="u-name" required error={form.formState.errors.fullName?.message}><Input id="u-name" {...form.register('fullName', { required: 'Required' })} /></Field>
          <Field label="Phone" htmlFor="u-phone"><Input id="u-phone" type="tel" {...form.register('phone')} /></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Roles <span className="text-destructive">*</span></legend>
            <div className="space-y-2">
              {assignable.map((r) => (
                <label key={r.id} className="flex items-start gap-2 text-sm">
                  <Checkbox checked={selected.includes(r.id)} onCheckedChange={(v) => form.setValue('roleIds', v ? [...selected, r.id] : selected.filter((x) => x !== r.id), { shouldDirty: true })} className="mt-0.5" />
                  <span><span className="font-medium">{r.name}</span>{r.description && <span className="block text-xs text-muted-foreground">{r.description}</span>}</span>
                </label>
              ))}
            </div>
            {form.formState.errors.roleIds && <p className="mt-1 text-sm text-destructive">{form.formState.errors.roleIds.message}</p>}
          </fieldset>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!selected.length}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsersPage() {
  const { can, user: me } = useAuth();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api<AdminUser[]>('/admin/users') });
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => api<Role[]>('/admin/roles') });
  const [dialog, setDialog] = useState<{ open: boolean; user: AdminUser | null }>({ open: false, user: null });
  const [link, setLink] = useState<{ link: string; emailed: boolean } | null>(null);
  const [q, setQ] = useState('');
  const manage = can(P.USERS_MANAGE);
  const list = (users.data ?? []).filter((u) => !q || `${u.fullName} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast.success(ok); void qc.invalidateQueries({ queryKey: ['admin', 'users'] }); } catch (e) { toast.error(errorMessage(e)); }
  };
  const toggleActive = async (u: AdminUser) => {
    if (u.isActive && !(await confirm({ title: `Deactivate ${u.fullName}?`, description: 'They will be signed out immediately and cannot sign in until reactivated.', destructive: true, confirmLabel: 'Deactivate' }))) return;
    await act(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { isActive: !u.isActive } }), u.isActive ? 'User deactivated' : 'User activated');
  };
  const reset = async (u: AdminUser) => {
    if (!(await confirm({ title: `Reset password for ${u.fullName}?`, description: 'Their current password stops working and all their sessions are signed out.', confirmLabel: 'Reset password' }))) return;
    try {
      const r = await api<{ resetLink: string; emailed: boolean }>(`/admin/users/${u.id}/reset-password`, { method: 'POST' });
      setLink({ link: r.resetLink, emailed: r.emailed });
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Admin users" description="People who can sign in to this portal." actions={manage && <Button onClick={() => setDialog({ open: true, user: null })} data-testid="add-user"><Plus /> Add user</Button>} />
      <Card className="overflow-hidden">
        <div className="border-b p-3"><Input className="h-9 max-w-sm" placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" /></div>
        {users.isLoading ? <Skeleton className="m-3 h-48" /> : list.length === 0 ? <div className="p-6"><EmptyState title="No users found" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-2.5">User</th><th className="px-3 py-2.5">Roles</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Last sign-in</th>{manage && <th className="px-3 py-2.5 text-right">Actions</th>}</tr></thead>
              <tbody>
                {list.map((u) => {
                  const self = u.id === me?.id;
                  const protectedSuper = u.roles.some((r) => r.isSuperAdmin) && !me?.isSuperAdmin;
                  return (
                    <tr key={u.id} className={cn('border-t', !u.isActive && 'opacity-60')}>
                      <td className="px-3 py-2.5"><p className="font-medium">{u.fullName}{self && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
                      <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r.id} variant={r.isSuperAdmin ? 'gold' : 'default'}>{r.name}</Badge>)}</div></td>
                      <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">
                        {u.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="muted">Inactive</Badge>}
                        {u.locked && <Badge variant="destructive"><Lock className="h-3 w-3" /> Locked</Badge>}
                        {u.mustChangePassword && <Badge variant="warning">Password setup pending</Badge>}
                      </div></td>
                      <td className="px-3 py-2.5 text-xs">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                      {manage && (
                        <td className="px-3 py-2.5"><div className="flex justify-end gap-1">
                          {!protectedSuper && <>
                            <Button size="icon" variant="ghost" onClick={() => setDialog({ open: true, user: u })} aria-label={`Edit ${u.fullName}`}><Pencil /></Button>
                            {u.locked && <Button size="icon" variant="ghost" onClick={() => void act(() => api(`/admin/users/${u.id}/unlock`, { method: 'POST' }), 'Account unlocked')} aria-label={`Unlock ${u.fullName}`} title="Unlock"><Unlock /></Button>}
                            {!self && <Button size="icon" variant="ghost" onClick={() => void reset(u)} aria-label={`Reset password for ${u.fullName}`} title="Reset password"><KeyRound /></Button>}
                            {!self && <Button size="icon" variant="ghost" onClick={() => void toggleActive(u)} aria-label={`${u.isActive ? 'Deactivate' : 'Activate'} ${u.fullName}`} title={u.isActive ? 'Deactivate' : 'Activate'}>{u.isActive ? <UserX /> : <UserCheck />}</Button>}
                          </>}
                        </div></td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <UserDialog user={dialog.user} roles={roles.data ?? []} open={dialog.open} onClose={() => setDialog({ open: false, user: null })} onLink={(l, emailed) => setLink({ link: l, emailed })} />
      <LinkNotice link={link?.link ?? null} emailed={!!link?.emailed} onClose={() => setLink(null)} />
    </div>
  );
}

/* ───────────────────────────── Roles ───────────────────────────── */

function RoleEditor({ role, permissions, onDone }: { role: Role | null; permissions: Permission[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [keys, setKeys] = useState<string[]>(role?.permissionKeys ?? []);
  const modules = useMemo(() => {
    const m = new Map<string, Permission[]>();
    for (const p of permissions) m.set(p.module, [...(m.get(p.module) ?? []), p]);
    return [...m.entries()];
  }, [permissions]);
  const locked = !!role?.isSuperAdmin;
  const save = useMutation({
    mutationFn: () => api(role ? `/admin/roles/${role.id}` : '/admin/roles', { method: role ? 'PATCH' : 'POST', body: { name, description, permissionKeys: keys } }),
    onSuccess: () => { toast.success('Role saved'); void qc.invalidateQueries({ queryKey: ['admin', 'roles'] }); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const toggle = (k: string, on: boolean) => setKeys((cur) => (on ? [...new Set([...cur, k])] : cur.filter((x) => x !== k)));
  return (
    <Card>
      <CardHeader><CardTitle>{role ? `Edit role: ${role.name}` : 'New role'}</CardTitle>
        {locked && <CardDescription>The Super Administrator role always has every permission and cannot be changed.</CardDescription>}
        {role?.isSystem && !locked && <CardDescription>Built-in role: its permissions can be adjusted, but it cannot be deleted.</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="r-name" required><Input id="r-name" value={name} onChange={(e) => setName(e.target.value)} disabled={locked || role?.isSystem} /></Field>
          <Field label="Description" htmlFor="r-desc"><Textarea id="r-desc" rows={1} value={description} onChange={(e) => setDescription(e.target.value)} disabled={locked} /></Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {modules.map(([mod, perms]) => (
            <fieldset key={mod} className="rounded-md border p-3" disabled={locked}>
              <legend className="px-1 text-sm font-semibold capitalize">{mod}</legend>
              <div className="space-y-2">
                {perms.map((p) => (
                  <label key={p.key} className="flex items-start gap-2 text-sm">
                    <Checkbox checked={locked || keys.includes(p.key)} onCheckedChange={(v) => toggle(p.key, !!v)} disabled={locked} className="mt-0.5" aria-label={p.key} />
                    <span><span className="font-mono text-xs">{p.key}</span><span className="block text-xs text-muted-foreground">{p.description}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button variant="ghost" onClick={onDone}>Cancel</Button>
          {!locked && <Button onClick={() => save.mutate()} loading={save.isPending} disabled={name.trim().length < 2}><Save /> Save role</Button>}
        </div>
      </CardContent>
    </Card>
  );
}

export function RolesPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => api<Role[]>('/admin/roles') });
  const perms = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => api<Permission[]>('/admin/permissions') });
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const remove = async (r: Role) => {
    if (!(await confirm({ title: `Delete role "${r.name}"?`, description: 'Roles still assigned to users cannot be deleted.', destructive: true, confirmLabel: 'Delete' }))) return;
    try { await api(`/admin/roles/${r.id}`, { method: 'DELETE' }); toast.success('Role deleted'); void qc.invalidateQueries({ queryKey: ['admin', 'roles'] }); } catch (e) { toast.error(errorMessage(e)); }
  };
  if (editing && perms.data) return <div><PageHeader title="Roles & permissions" /><RoleEditor key={editing === 'new' ? 'new' : editing.id} role={editing === 'new' ? null : editing} permissions={perms.data} onDone={() => setEditing(null)} /></div>;
  const allKeys = perms.data?.map((p) => p.key) ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title="Roles & permissions" description="Permissions are enforced by the server on every request; the menu simply hides what a role cannot use." actions={<Button onClick={() => setEditing('new')}><Plus /> New role</Button>} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.isLoading ? <Skeleton className="h-40" /> : roles.data?.map((r) => (
          <Card key={r.id} className="flex flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div><h3 className="flex items-center gap-1.5 font-semibold">{r.isSuperAdmin && <ShieldCheck className="h-4 w-4 text-gold" />}{r.name}</h3><p className="text-xs text-muted-foreground">{r.userCount} user{r.userCount === 1 ? '' : 's'} · {r.isSuperAdmin ? 'all' : r.permissionKeys.length} permissions</p></div>
              {r.isSystem && <Badge variant="muted">built-in</Badge>}
            </div>
            {r.description && <p className="mt-2 flex-1 text-sm text-muted-foreground">{r.description}</p>}
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(r)}><Pencil /> {r.isSuperAdmin ? 'View' : 'Edit'}</Button>
              {!r.isSystem && <Button size="sm" variant="ghost" onClick={() => void remove(r)}><Trash2 /> Delete</Button>}
            </div>
          </Card>
        ))}
      </div>
      {roles.data && perms.data && (
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Permission matrix</CardTitle></CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60"><tr><th className="sticky left-0 bg-muted/60 px-3 py-2 text-left">Permission</th>{roles.data.map((r) => <th key={r.id} className="px-2 py-2 text-center font-medium">{r.name}</th>)}</tr></thead>
              <tbody>
                {allKeys.map((k) => (
                  <tr key={k} className="border-t">
                    <td className="sticky left-0 bg-card px-3 py-1.5 font-mono">{k}</td>
                    {roles.data.map((r) => { const has = r.isSuperAdmin || r.permissionKeys.includes(k); return <td key={r.id} className="px-2 py-1.5 text-center">{has ? <span className="font-bold text-primary" aria-label="yes">✓</span> : <span className="text-muted-foreground" aria-label="no">·</span>}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/* ───────────────────────────── Audit log ───────────────────────────── */

export function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<{ q?: string; action?: string; success?: string; from?: string; to?: string }>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const actions = useQuery({ queryKey: ['admin', 'audit-actions'], queryFn: () => api<string[]>('/admin/audit-logs/actions') });
  const q = useQuery({
    queryKey: ['admin', 'audit', page, filters],
    queryFn: () => apiWithMeta<AuditEntry[], PageMeta>('/admin/audit-logs', { query: { page, pageSize: 50, ...filters } }),
    placeholderData: keepPreviousData,
  });
  const set = (patch: typeof filters) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const meta = q.data?.meta;
  return (
    <div className="space-y-4">
      <PageHeader title="Audit log" description="Append-only record of sign-ins, changes, check-ins and exports. Entries cannot be edited or deleted." />
      <Card className="flex flex-wrap items-end gap-2 p-3">
        <Input className="h-9 w-56" placeholder="Search email, action, IP…" defaultValue={filters.q} onKeyDown={(e) => e.key === 'Enter' && set({ q: (e.target as HTMLInputElement).value || undefined })} onBlur={(e) => set({ q: e.target.value || undefined })} aria-label="Search audit log" />
        <NativeSelect className="h-9 w-56" value={filters.action ?? ''} onChange={(e) => set({ action: e.target.value || undefined })} aria-label="Action">
          <option value="">All actions</option>
          {(actions.data ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
        </NativeSelect>
        <NativeSelect className="h-9 w-36" value={filters.success ?? ''} onChange={(e) => set({ success: e.target.value || undefined })} aria-label="Outcome"><option value="">Any outcome</option><option value="true">Succeeded</option><option value="false">Failed</option></NativeSelect>
        <div><Label htmlFor="a-from" className="text-xs">From</Label><Input id="a-from" type="date" className="h-9" value={filters.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} /></div>
        <div><Label htmlFor="a-to" className="text-xs">To</Label><Input id="a-to" type="date" className="h-9" value={filters.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} /></div>
      </Card>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-2.5">Time</th><th className="px-3 py-2.5">User</th><th className="px-3 py-2.5">Action</th><th className="px-3 py-2.5">Resource</th><th className="px-3 py-2.5">IP</th><th className="px-3 py-2.5">Result</th></tr></thead>
            <tbody>
              {q.isLoading ? <tr><td colSpan={6} className="p-3"><Skeleton className="h-40" /></td></tr> : !q.data?.data.length ? <tr><td colSpan={6} className="p-6"><EmptyState title="No entries" /></td></tr> : q.data.data.map((a) => (
                <Fragment key={a.id}>
                  <tr className="cursor-pointer border-t hover:bg-accent/50" onClick={() => setExpanded(expanded === a.id ? null : a.id)} aria-expanded={expanded === a.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{formatDateTime(a.createdAt)}</td>
                    <td className="px-3 py-2"><span className="block">{a.userName ?? '—'}</span><span className="text-xs text-muted-foreground">{a.actorEmail}</span></td>
                    <td className="px-3 py-2 font-mono text-xs">{a.action}</td>
                    <td className="px-3 py-2 text-xs">{a.resourceType}{a.resourceId && <span className="block truncate text-muted-foreground">{a.resourceId}</span>}</td>
                    <td className="px-3 py-2 font-mono text-xs">{a.ipAddress}</td>
                    <td className="px-3 py-2">{a.success ? <Badge variant="success">ok</Badge> : <Badge variant="destructive">failed</Badge>}</td>
                  </tr>
                  {expanded === a.id && (
                    <tr className="bg-muted/30"><td colSpan={6} className="px-3 py-2">
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(a.metadata ?? {}, null, 2)}</pre>
                      {a.userAgent && <p className="mt-1 text-xs text-muted-foreground">{a.userAgent}</p>}
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {meta && (
          <div className="flex items-center justify-end gap-2 border-t px-3 py-2 text-sm">
            <span className="tabular-nums text-muted-foreground">{meta.total.toLocaleString()} entries · page {meta.page} of {meta.totalPages}</span>
            <Button size="icon" variant="outline" className="h-8 w-8" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <Button size="icon" variant="outline" className="h-8 w-8" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight /></Button>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ───────────────────────────── System settings ───────────────────────────── */

interface SystemResponse { settings: Record<string, unknown>; limits: { uploadHardCapMb: number; supportedExtensions: string[]; sessionIdleMinutes: number } }

export function SystemSettingsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'system'], queryFn: () => api<SystemResponse>('/admin/system-settings') });
  const [maxMb, setMaxMb] = useState<number>(20);
  const [exts, setExts] = useState<string[]>([]);
  useEffect(() => {
    if (!q.data) return;
    setMaxMb(Number(q.data.settings['uploads.maxSizeMb'] ?? q.data.limits.uploadHardCapMb));
    setExts((q.data.settings['uploads.allowedExtensions'] as string[] | undefined) ?? q.data.limits.supportedExtensions);
  }, [q.data]);
  const save = useMutation({
    mutationFn: () => api('/admin/system-settings', { method: 'PATCH', body: { 'uploads.maxSizeMb': maxMb, 'uploads.allowedExtensions': exts } }),
    onSuccess: () => { toast.success('Settings saved'); void qc.invalidateQueries({ queryKey: ['admin', 'system'] }); void qc.invalidateQueries({ queryKey: ['admin', 'materials'] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!q.data) return <Skeleton className="h-64" />;
  const { limits } = q.data;
  return (
    <div className="space-y-4">
      <PageHeader title="System settings" />
      <Card>
        <CardHeader><CardTitle>Event material uploads</CardTitle><CardDescription>The server enforces a hard cap of {limits.uploadHardCapMb} MB (UPLOAD_MAX_MB); the effective limit is the lower of the two.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Field label="Maximum file size (MB)" htmlFor="maxMb"><Input id="maxMb" type="number" min={1} max={200} className="w-32" value={maxMb} onChange={(e) => setMaxMb(Number(e.target.value))} /></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Allowed file types</legend>
            <div className="flex flex-wrap gap-3">
              {limits.supportedExtensions.map((x) => (
                <label key={x} className="flex items-center gap-1.5 text-sm"><Checkbox checked={exts.includes(x)} onCheckedChange={(v) => setExts((c) => (v ? [...c, x] : c.filter((e) => e !== x)))} /> .{x}</label>
              ))}
            </div>
          </fieldset>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!exts.length || maxMb < 1}><Save /> Save</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Security (environment-controlled)</CardTitle><CardDescription>These are set in the server environment by the system administrator; see docs/SECURITY.md.</CardDescription></CardHeader>
        <CardContent className="text-sm"><p>Admin sessions expire after <strong>{limits.sessionIdleMinutes} minutes</strong> of inactivity.</p></CardContent>
      </Card>
    </div>
  );
}
