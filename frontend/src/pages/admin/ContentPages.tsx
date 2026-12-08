import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, EyeOff, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, SwitchField, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, Dialog, DialogContent, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { moveItem, ReorderButtons } from '@/features/admin/reorder';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, apiWithMeta, ApiError, downloadFile, errorMessage } from '@/lib/api';
import { formatBytes, formatDateTime, formatHHmm } from '@/lib/utils';
import type { AdminMaterial, AgendaItem, AgendaKind, MaterialCategory } from '@/types';

/* ───────────────────────────── Agenda ───────────────────────────── */

const KINDS: AgendaKind[] = ['SESSION', 'KEYNOTE', 'CEREMONY', 'BREAK', 'NETWORKING'];
type AgendaForm = Omit<AgendaItem, 'id' | 'sortOrder'> & { description: string };

function AgendaDialog({ item, open, onClose }: { item: AgendaItem | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const form = useForm<AgendaForm>();
  useEffect(() => {
    if (open) form.reset(item ? { ...item, description: item.description ?? '' } : { startTime: '', endTime: '', title: '', responsible: '', description: '', kind: 'SESSION' });
  }, [open, item, form]);
  const save = useMutation({
    mutationFn: (v: AgendaForm) => api(item ? `/admin/agenda/${item.id}` : '/admin/agenda', { method: item ? 'PATCH' : 'POST', body: v }),
    onSuccess: () => {
      toast.success(item ? 'Agenda item updated' : 'Agenda item added');
      void qc.invalidateQueries({ queryKey: ['admin', 'agenda'] });
      void qc.invalidateQueries({ queryKey: ['public'] });
      onClose();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) form.setError(k as keyof AgendaForm, { message: m });
      toast.error(errorMessage(e));
    },
  });
  const err = (k: keyof AgendaForm) => form.formState.errors[k]?.message;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={item ? 'Edit agenda item' : 'Add agenda item'}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start (WAT)" htmlFor="startTime" required error={err('startTime')}><Input id="startTime" type="time" {...form.register('startTime', { required: 'Required' })} /></Field>
            <Field label="End (WAT)" htmlFor="endTime" required error={err('endTime')}><Input id="endTime" type="time" {...form.register('endTime', { required: 'Required' })} /></Field>
          </div>
          <Field label="Activity" htmlFor="title" required error={err('title')}><Input id="title" {...form.register('title', { required: 'Required' })} /></Field>
          <Field label="Responsible party / speaker" htmlFor="responsible" required error={err('responsible')}><Input id="responsible" {...form.register('responsible', { required: 'Required' })} /></Field>
          <Field label="Type" htmlFor="kind"><NativeSelect id="kind" {...form.register('kind')}>{KINDS.map((k) => <option key={k} value={k}>{k.charAt(0) + k.slice(1).toLowerCase()}</option>)}</NativeSelect></Field>
          <Field label="Description (optional)" htmlFor="description" error={err('description')}><Textarea id="description" rows={3} {...form.register('description')} /></Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AgendaPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['admin', 'agenda'], queryFn: () => api<AgendaItem[]>('/admin/agenda') });
  const [editing, setEditing] = useState<AgendaItem | null>(null);
  const [open, setOpen] = useState(false);
  const items = q.data ?? [];
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['admin', 'agenda'] }); void qc.invalidateQueries({ queryKey: ['public'] }); };

  const move = async (i: number, d: -1 | 1) => {
    const next = moveItem(items, i, d);
    qc.setQueryData(['admin', 'agenda'], next);
    try { await api('/admin/agenda/reorder', { method: 'POST', body: { ids: next.map((x) => x.id) } }); } catch (e) { toast.error(errorMessage(e)); }
    refresh();
  };
  const remove = async (it: AgendaItem) => {
    if (!(await confirm({ title: `Delete "${it.title}"?`, description: 'It will be removed from the public agenda.', destructive: true, confirmLabel: 'Delete' }))) return;
    try { await api(`/admin/agenda/${it.id}`, { method: 'DELETE' }); toast.success('Deleted'); refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Agenda" description="The programme shown on the public website. Times are West Africa Time." actions={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Add item</Button>} />
      <Card className="overflow-hidden">
        {q.isLoading ? <Skeleton className="h-64" /> : items.length === 0 ? <div className="p-6"><EmptyState title="No agenda items yet" /></div> : (
          <ol className="divide-y">
            {items.map((it, i) => (
              <li key={it.id} className="flex items-center gap-3 p-3">
                <ReorderButtons index={i} count={items.length} onMove={(d) => void move(i, d)} label={it.title} />
                <div className="w-28 shrink-0 text-sm font-semibold tabular-nums">{formatHHmm(it.startTime)}–{formatHHmm(it.endTime)}</div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{it.title}</p>
                  <p className="text-sm text-muted-foreground">{it.responsible}</p>
                </div>
                <Badge variant={it.kind === 'BREAK' ? 'muted' : it.kind === 'KEYNOTE' ? 'gold' : 'default'} className="hidden sm:inline-flex">{it.kind.toLowerCase()}</Badge>
                <Button size="icon" variant="ghost" onClick={() => { setEditing(it); setOpen(true); }} aria-label={`Edit ${it.title}`}><Pencil /></Button>
                <Button size="icon" variant="ghost" onClick={() => void remove(it)} aria-label={`Delete ${it.title}`}><Trash2 /></Button>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <AgendaDialog item={editing} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/* ───────────────────────────── Materials ───────────────────────────── */

const CATEGORIES: { value: MaterialCategory; label: string }[] = [
  { value: 'BROCHURE', label: 'Brochure' }, { value: 'PROGRAMME', label: 'Programme' }, { value: 'PRESENTATION', label: 'Presentation' },
  { value: 'TECHNICAL_PAPER', label: 'Technical paper' }, { value: 'REPORT', label: 'Report' }, { value: 'GUIDELINE', label: 'Guideline' }, { value: 'OTHER', label: 'Other' },
];

interface MaterialForm { title: string; description: string; category: MaterialCategory; isPublished: boolean; showOnConfirmation: boolean }

function MaterialDialog({ item, open, onClose, limits }: { item: AdminMaterial | null; open: boolean; onClose: () => void; limits?: { maxBytes: number; allowedExtensions: string[] } }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const form = useForm<MaterialForm>();
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setFileError(null);
    form.reset(item ? { title: item.title, description: item.description ?? '', category: item.category, isPublished: item.isPublished, showOnConfirmation: item.showOnConfirmation } : { title: '', description: '', category: 'OTHER', isPublished: false, showOnConfirmation: true });
  }, [open, item, form]);

  const pick = (f: File | undefined) => {
    setFileError(null);
    if (!f) return setFile(null);
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
    if (limits && !limits.allowedExtensions.includes(ext)) return setFileError(`Unsupported file type. Allowed: ${limits.allowedExtensions.join(', ')}`);
    if (limits && f.size > limits.maxBytes) return setFileError(`File is too large (max ${formatBytes(limits.maxBytes)}).`);
    setFile(f);
    if (!form.getValues('title')) form.setValue('title', f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  };

  const save = useMutation({
    mutationFn: (v: MaterialForm) => {
      if (item) return api(`/admin/event-materials/${item.id}`, { method: 'PATCH', body: v });
      if (!file) throw new Error('Choose a file to upload.');
      const fd = new FormData();
      fd.append('title', v.title);
      fd.append('description', v.description);
      fd.append('category', v.category);
      fd.append('isPublished', String(v.isPublished));
      fd.append('showOnConfirmation', String(v.showOnConfirmation));
      fd.append('file', file);
      return api('/admin/event-materials', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      toast.success(item ? 'Material updated' : 'Material uploaded');
      void qc.invalidateQueries({ queryKey: ['admin', 'materials'] });
      void qc.invalidateQueries({ queryKey: ['public'] });
      onClose();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) k === 'file' ? setFileError(m) : form.setError(k as keyof MaterialForm, { message: m });
      toast.error(errorMessage(e));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={item ? 'Edit material' : 'Upload material'} description={!item && limits ? `PDF, Word, PowerPoint or Excel. Max ${formatBytes(limits.maxBytes)}. Files are checked for type and macros.` : undefined}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          {!item && (
            <Field label="File" htmlFor="file" required error={fileError ?? undefined}>
              <Input id="file" ref={fileRef} type="file" accept={limits?.allowedExtensions.map((e) => '.' + e).join(',')} onChange={(e) => pick(e.target.files?.[0])} data-testid="material-file" />
            </Field>
          )}
          <Field label="Title" htmlFor="m-title" required error={form.formState.errors.title?.message}><Input id="m-title" {...form.register('title', { required: 'Title is required', minLength: { value: 2, message: 'Title is required' } })} /></Field>
          <Field label="Category" htmlFor="m-cat"><NativeSelect id="m-cat" {...form.register('category')}>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</NativeSelect></Field>
          <Field label="Description" htmlFor="m-desc"><Textarea id="m-desc" rows={2} {...form.register('description')} /></Field>
          <SwitchField label="Published" description="Visible and downloadable on the public website." checked={form.watch('isPublished')} onCheckedChange={(v) => form.setValue('isPublished', v)} />
          <SwitchField label="Show on confirmation page" checked={form.watch('showOnConfirmation')} onCheckedChange={(v) => form.setValue('showOnConfirmation', v)} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!item && !file}>{item ? 'Save' : <><Upload /> Upload</>}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MaterialsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['admin', 'materials'], queryFn: () => apiWithMeta<AdminMaterial[], { maxBytes: number; allowedExtensions: string[] }>('/admin/event-materials') });
  const [editing, setEditing] = useState<AdminMaterial | null>(null);
  const [open, setOpen] = useState(false);
  const items = q.data?.data ?? [];
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['admin', 'materials'] }); void qc.invalidateQueries({ queryKey: ['public'] }); };

  const patch = async (m: AdminMaterial, body: Partial<MaterialForm>, ok: string) => {
    try { await api(`/admin/event-materials/${m.id}`, { method: 'PATCH', body }); toast.success(ok); refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const move = async (i: number, d: -1 | 1) => {
    const next = moveItem(items, i, d);
    try { await api('/admin/event-materials/reorder', { method: 'POST', body: { ids: next.map((x) => x.id) } }); } catch (e) { toast.error(errorMessage(e)); }
    refresh();
  };
  const remove = async (m: AdminMaterial) => {
    if (!(await confirm({ title: `Delete "${m.title}"?`, description: 'The file will be removed permanently.', destructive: true, confirmLabel: 'Delete' }))) return;
    try { await api(`/admin/event-materials/${m.id}`, { method: 'DELETE' }); toast.success('Deleted'); refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Event materials" description="Documents for participants. Only published materials appear on the website." actions={<Button onClick={() => { setEditing(null); setOpen(true); }} data-testid="upload-material"><Upload /> Upload</Button>} />
      <Card className="overflow-hidden">
        {q.isLoading ? <Skeleton className="h-48" /> : items.length === 0 ? <div className="p-6"><EmptyState title="No materials yet" description="Upload brochures, the programme, presentations or technical papers." /></div> : (
          <ul className="divide-y">
            {items.map((m, i) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 p-3">
                <ReorderButtons index={i} count={items.length} onMove={(d) => void move(i, d)} label={m.title} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.title} <span className="text-xs uppercase text-muted-foreground">.{m.extension} · {formatBytes(m.sizeBytes)}</span></p>
                  <p className="text-xs text-muted-foreground">{CATEGORIES.find((c) => c.value === m.category)?.label} · {m.originalFilename} · uploaded {formatDateTime(m.createdAt)}{m.uploadedBy && ` by ${m.uploadedBy.fullName}`}</p>
                </div>
                {m.isPublished ? <Badge variant="success">Published</Badge> : <Badge variant="muted">Draft</Badge>}
                <Button size="sm" variant="outline" onClick={() => void patch(m, { isPublished: !m.isPublished }, m.isPublished ? 'Unpublished' : 'Published')}>{m.isPublished ? <><EyeOff /> Unpublish</> : <><Eye /> Publish</>}</Button>
                <Button size="icon" variant="ghost" onClick={() => void downloadFile(`/admin/event-materials/${m.id}/download`, {}, m.originalFilename).catch((e) => toast.error(errorMessage(e)))} aria-label={`Download ${m.title}`}><Download /></Button>
                <Button size="icon" variant="ghost" onClick={() => { setEditing(m); setOpen(true); }} aria-label={`Edit ${m.title}`}><Pencil /></Button>
                <Button size="icon" variant="ghost" onClick={() => void remove(m)} aria-label={`Delete ${m.title}`}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <MaterialDialog item={editing} open={open} onClose={() => setOpen(false)} limits={q.data?.meta} />
    </div>
  );
}
