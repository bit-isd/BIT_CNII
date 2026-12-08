import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NativeSelect, Switch, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, Dialog, DialogContent, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { moveItem, ReorderButtons } from '@/features/admin/reorder';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, ApiError, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { LookupCategory, LookupOption } from '@/types';

const KIND_LABEL: Record<LookupCategory['kind'], string> = { TITLE: 'Titles', SECTOR: 'Sectors', LGA: 'LGAs', ORGANISATION: 'Organisations', DESIGNATION: 'Designations', OTHER: 'Other' };

function useInvalidateLists() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'options'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'form-options'] });
    void qc.invalidateQueries({ queryKey: ['public'] });
  };
}

interface OptionForm { label: string; code: string; description: string; requiresDetail: boolean; isActive: boolean }

function OptionDialog({ category, option, open, onClose }: { category: LookupCategory; option: LookupOption | null; open: boolean; onClose: () => void }) {
  const invalidate = useInvalidateLists();
  const form = useForm<OptionForm>();
  useEffect(() => {
    if (open) form.reset(option ? { label: option.label, code: option.code ?? '', description: option.description ?? '', requiresDetail: option.requiresDetail, isActive: option.isActive } : { label: '', code: '', description: '', requiresDetail: false, isActive: true });
  }, [open, option, form]);
  const save = useMutation({
    mutationFn: (v: OptionForm) => api(option ? `/admin/categories/options/${option.id}` : `/admin/categories/${category.id}/options`, { method: option ? 'PATCH' : 'POST', body: v }),
    onSuccess: () => { toast.success(option ? 'Option updated' : 'Option added'); invalidate(); onClose(); },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) form.setError(k as keyof OptionForm, { message: m });
      toast.error(errorMessage(e));
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={option ? `Edit option` : `Add to ${category.name}`}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <Field label="Label" htmlFor="o-label" required error={form.formState.errors.label?.message}><Input id="o-label" autoFocus {...form.register('label', { required: 'Required' })} data-testid="option-label" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code / abbreviation (optional)" htmlFor="o-code" error={form.formState.errors.code?.message}><Input id="o-code" {...form.register('code')} /></Field>
          </div>
          <Field label="Description (optional)" htmlFor="o-desc"><Textarea id="o-desc" rows={2} {...form.register('description')} /></Field>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={form.watch('requiresDetail')} onCheckedChange={(v) => form.setValue('requiresDetail', !!v)} className="mt-0.5" />
            <span><span className="font-medium">Ask for details</span><span className="block text-muted-foreground">Shows a "please specify" text box when selected (e.g. "Other").</span></span>
          </label>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.watch('isActive')} onCheckedChange={(v) => form.setValue('isActive', !!v)} /> Active (available on forms)</label>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} data-testid="save-option">Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CategoryDialog({ category, open, onClose }: { category: LookupCategory | null; open: boolean; onClose: () => void }) {
  const invalidate = useInvalidateLists();
  const form = useForm<{ name: string; description: string; kind: string; code: string }>();
  useEffect(() => { if (open) form.reset(category ? { name: category.name, description: category.description ?? '', kind: category.kind, code: category.code } : { name: '', description: '', kind: 'ORGANISATION', code: '' }); }, [open, category, form]);
  const save = useMutation({
    mutationFn: (v: { name: string; description: string; kind: string; code: string }) =>
      category ? api(`/admin/categories/${category.id}`, { method: 'PATCH', body: { name: v.name, description: v.description } }) : api('/admin/categories', { method: 'POST', body: v }),
    onSuccess: () => { toast.success('Saved'); invalidate(); onClose(); },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, m] of Object.entries(e.fields)) form.setError(k as 'name', { message: m });
      toast.error(errorMessage(e));
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={category ? 'Edit list' : 'New list'} description={category ? undefined : 'Organisation lists appear as groups in the registration form’s organisation search.'}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <Field label="Name" htmlFor="c-name" required error={form.formState.errors.name?.message}><Input id="c-name" {...form.register('name', { required: 'Required' })} /></Field>
          {!category && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Type" htmlFor="c-kind"><NativeSelect id="c-kind" {...form.register('kind')}><option value="ORGANISATION">Organisation group</option><option value="DESIGNATION">Designations</option><option value="OTHER">Other</option></NativeSelect></Field>
              <Field label="Code" htmlFor="c-code" hint="e.g. NGO_PARTNERS" error={form.formState.errors.code?.message}><Input id="c-code" className="uppercase" {...form.register('code', { required: 'Required' })} /></Field>
            </div>
          )}
          <Field label="Description" htmlFor="c-desc"><Textarea id="c-desc" rows={2} {...form.register('description')} /></Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CategoriesPage() {
  const confirm = useConfirm();
  const invalidate = useInvalidateLists();
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api<LookupCategory[]>('/admin/categories') });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | 'active' | 'inactive'>('');
  const [optDialog, setOptDialog] = useState<{ open: boolean; option: LookupOption | null }>({ open: false, option: null });
  const [catDialog, setCatDialog] = useState<{ open: boolean; category: LookupCategory | null }>({ open: false, category: null });
  const selected = cats.data?.find((c) => c.id === selectedId) ?? cats.data?.[0];
  const optionsKey = ['admin', 'options', selected?.id, q, status];
  const opts = useQuery({ queryKey: optionsKey, queryFn: () => api<{ options: LookupOption[] }>(`/admin/categories/${selected!.id}/options`, { query: { q: q || undefined, status: status || undefined } }).then((r) => r.options), enabled: !!selected });
  const options = opts.data ?? [];
  const grouped = useMemo(() => {
    const m = new Map<string, LookupCategory[]>();
    for (const c of cats.data ?? []) m.set(KIND_LABEL[c.kind], [...(m.get(KIND_LABEL[c.kind]) ?? []), c]);
    return [...m.entries()];
  }, [cats.data]);

  const toggle = async (o: LookupOption) => {
    try { await api(`/admin/categories/options/${o.id}`, { method: 'PATCH', body: { isActive: !o.isActive } }); toast.success(o.isActive ? `"${o.label}" deactivated` : `"${o.label}" activated`); invalidate(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const remove = async (o: LookupOption) => {
    if (!(await confirm({ title: `Delete "${o.label}"?`, description: 'Only options that have never been used can be deleted.', destructive: true, confirmLabel: 'Delete' }))) return;
    try { await api(`/admin/categories/options/${o.id}`, { method: 'DELETE' }); toast.success('Deleted'); invalidate(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const move = async (i: number, d: -1 | 1) => {
    if (!selected) return;
    const next = moveItem(options, i, d);
    qc.setQueryData(optionsKey, next);
    try { await api(`/admin/categories/${selected.id}/options/reorder`, { method: 'POST', body: { ids: next.map((o) => o.id) } }); } catch (e) { toast.error(errorMessage(e)); }
    invalidate();
  };
  const removeCategory = async (c: LookupCategory) => {
    if (!(await confirm({ title: `Delete list "${c.name}"?`, description: 'Only empty, unused custom lists can be deleted.', destructive: true, confirmLabel: 'Delete' }))) return;
    try { await api(`/admin/categories/${c.id}`, { method: 'DELETE' }); toast.success('List deleted'); setSelectedId(null); invalidate(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const filtering = !!q || !!status;

  return (
    <div>
      <PageHeader title="Dropdown lists" description="Manage the options offered on the registration forms. Options in use cannot be deleted — deactivate them instead." actions={<Button variant="outline" onClick={() => setCatDialog({ open: true, category: null })}><Plus /> New list</Button>} />
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Card className="h-fit p-2">
          {cats.isLoading ? <Skeleton className="h-64" /> : (
            <nav aria-label="Lists" className="space-y-3">
              {grouped.map(([group, list]) => (
                <div key={group}>
                  <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
                  {list.map((c) => (
                    <button key={c.id} type="button" onClick={() => { setSelectedId(c.id); setQ(''); setStatus(''); }} aria-current={selected?.id === c.id}
                      className={cn('flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent', selected?.id === c.id && 'bg-primary/10 font-medium text-primary')}>
                      <span className="truncate">{c.name}</span><span className="ml-2 text-xs tabular-nums text-muted-foreground">{c.activeCount}/{c.optionCount}</span>
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          )}
        </Card>

        {selected && (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b p-4">
              <div>
                <h2 className="flex items-center gap-2 font-semibold">{selected.name}{selected.isSystem && <Badge variant="muted" title="System list: it can be edited but not deleted"><Lock className="h-3 w-3" /> system</Badge>}</h2>
                {selected.description && <p className="text-sm text-muted-foreground">{selected.description}</p>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setCatDialog({ open: true, category: selected })}><Pencil /> Rename</Button>
                {!selected.isSystem && <Button size="sm" variant="ghost" onClick={() => void removeCategory(selected)}><Trash2 /> Delete list</Button>}
                <Button size="sm" onClick={() => setOptDialog({ open: true, option: null })} data-testid="add-option"><Plus /> Add option</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-b p-3">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-9 pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search options…" aria-label="Search options" /></div>
              <NativeSelect className="h-9 w-36" value={status} onChange={(e) => setStatus(e.target.value as '' | 'active' | 'inactive')} aria-label="Status filter"><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></NativeSelect>
            </div>
            {opts.isLoading ? <Skeleton className="m-3 h-48" /> : options.length === 0 ? <div className="p-6"><EmptyState title="No options" description={filtering ? 'Nothing matches the search.' : 'Add the first option.'} /></div> : (
              <ul className="divide-y" data-testid="option-list">
                {options.map((o, i) => (
                  <li key={o.id} className={cn('flex items-center gap-3 px-3 py-2', !o.isActive && 'bg-muted/40')}>
                    <ReorderButtons index={i} count={options.length} onMove={(d) => void move(i, d)} label={o.label} disabled={filtering} />
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm font-medium', !o.isActive && 'text-muted-foreground line-through decoration-1')}>{o.label}{o.code && <span className="ml-2 text-xs text-muted-foreground">{o.code}</span>}{o.requiresDetail && <Badge variant="outline" className="ml-2">asks for details</Badge>}</p>
                      {o.description && <p className="truncate text-xs text-muted-foreground">{o.description}</p>}
                    </div>
                    <span className="text-xs tabular-nums text-muted-foreground" title="Registrations using this option">{o.usageCount} used</span>
                    <Switch checked={o.isActive} onCheckedChange={() => void toggle(o)} aria-label={`${o.isActive ? 'Deactivate' : 'Activate'} ${o.label}`} />
                    <Button size="icon" variant="ghost" onClick={() => setOptDialog({ open: true, option: o })} aria-label={`Edit ${o.label}`}><Pencil /></Button>
                    <Button size="icon" variant="ghost" disabled={o.usageCount > 0} title={o.usageCount > 0 ? 'In use — deactivate instead' : 'Delete'} onClick={() => void remove(o)} aria-label={`Delete ${o.label}`}><Trash2 /></Button>
                  </li>
                ))}
              </ul>
            )}
            {filtering && options.length > 1 && <p className="border-t p-2 text-center text-xs text-muted-foreground">Clear the search and filter to reorder.</p>}
          </Card>
        )}
      </div>
      {selected && <OptionDialog category={selected} option={optDialog.option} open={optDialog.open} onClose={() => setOptDialog({ open: false, option: null })} />}
      <CategoryDialog category={catDialog.category} open={catDialog.open} onClose={() => setCatDialog({ open: false, category: null })} />
    </div>
  );
}
