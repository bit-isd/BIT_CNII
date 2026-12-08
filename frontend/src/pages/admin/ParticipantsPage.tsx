import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowSelectionState, type VisibilityState } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Filter, Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, NativeSelect } from '@/components/ui/form-controls';
import { MultiSelect } from '@/components/ui/multi-select';
import { Badge, Card, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { P, useAuth } from '@/features/auth/auth';
import { ExportMenu } from '@/features/participants/ExportMenu';
import { useAdminFormOptions, useBulkAction, useParticipants, type ListParams, type ParticipantFilters } from '@/features/participants/queries';
import { PageHeader } from '@/layouts/AdminLayout';
import { errorMessage } from '@/lib/api';
import { cn, formatDateTime } from '@/lib/utils';
import type { Participant } from '@/types';

const COL_KEY = 'bitcnii-participant-columns';

export function StatusBadge({ p }: { p: Pick<Participant, 'status' | 'deletedAt'> }) {
  if (p.deletedAt) return <Badge variant="muted">Archived</Badge>;
  if (p.status === 'CANCELLED') return <Badge variant="destructive">Cancelled</Badge>;
  if (p.status === 'DUPLICATE') return <Badge variant="warning">Duplicate</Badge>;
  return <Badge variant="success">Registered</Badge>;
}

function useListParams(): [ListParams, (patch: Partial<ListParams>) => void] {
  const [sp, setSp] = useSearchParams();
  const list = (k: string) => sp.get(k)?.split(',').filter(Boolean) ?? [];
  const params: ListParams = {
    q: sp.get('q') ?? undefined,
    page: Number(sp.get('page') ?? 1),
    pageSize: Number(sp.get('pageSize') ?? 25),
    sort: sp.get('sort') ?? 'createdAt',
    order: (sp.get('order') as 'asc' | 'desc') ?? 'desc',
    sectorIds: list('sectorIds'),
    lgaIds: list('lgaIds'),
    organisationIds: list('organisationIds'),
    organisation: sp.get('organisation') ?? undefined,
    status: list('status'),
    source: sp.get('source') ?? undefined,
    checkedIn: sp.get('checkedIn') ?? undefined,
    from: sp.get('from') ?? undefined,
    to: sp.get('to') ?? undefined,
    archived: sp.get('archived') ?? undefined,
  };
  const update = (patch: Partial<ListParams>) => {
    const next = { ...params, ...patch };
    if (!('page' in patch)) next.page = 1;
    const out = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
      if ((k === 'page' && v === 1) || (k === 'pageSize' && v === 25) || (k === 'sort' && v === 'createdAt') || (k === 'order' && v === 'desc')) continue;
      out.set(k, Array.isArray(v) ? v.join(',') : String(v));
    }
    setSp(out, { replace: true });
  };
  return [params, update];
}

export function ParticipantsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [params, update] = useListParams();
  const [search, setSearch] = useState(params.q ?? '');
  const [showFilters, setShowFilters] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    try {
      return JSON.parse(localStorage.getItem(COL_KEY) ?? '{}');
    } catch {
      return {};
    }
  });
  useEffect(() => localStorage.setItem(COL_KEY, JSON.stringify(visibility)), [visibility]);

  // Debounced global search
  useEffect(() => {
    const t = setTimeout(() => { if ((params.q ?? '') !== search) update({ q: search || undefined }); }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const { data, isLoading, isFetching, isError, error } = useParticipants(params);
  const options = useAdminFormOptions();
  const bulk = useBulkAction();
  const rows = data?.data ?? [];
  const meta = data?.meta;
  useEffect(() => setRowSelection({}), [params.page, params.pageSize, params.q, params.sort, params.order]);
  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);

  const sortHeader = (label: string, key: string) => {
    const active = params.sort === key;
    const Icon = !active ? ArrowUpDown : params.order === 'asc' ? ArrowUp : ArrowDown;
    return (
      <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-foreground" onClick={() => update({ sort: key, order: active && params.order === 'asc' ? 'desc' : 'asc' })} aria-label={`Sort by ${label}`}>
        {label} <Icon className={cn('h-3.5 w-3.5', !active && 'opacity-40')} aria-hidden />
      </button>
    );
  };

  const columns = useMemo<ColumnDef<Participant>[]>(() => [
    {
      id: 'select',
      enableHiding: false,
      header: ({ table }) => <Checkbox aria-label="Select all on page" checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false} onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)} />,
      cell: ({ row }) => <Checkbox aria-label={`Select ${row.original.fullName}`} checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} onClick={(e) => e.stopPropagation()} />,
    },
    { id: 'registrationNumber', header: () => sortHeader('Reg. No.', 'registrationNumber'), cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.registrationNumber}</span> },
    { id: 'name', header: () => sortHeader('Full name', 'name'), cell: ({ row }) => <span className="font-medium">{[row.original.title, row.original.fullName].filter(Boolean).join(' ')}</span> },
    { id: 'email', header: () => sortHeader('Email', 'email'), cell: ({ row }) => <span className="text-muted-foreground">{row.original.email ?? '—'}</span> },
    { id: 'phone', header: () => sortHeader('Phone', 'phone'), cell: ({ row }) => <span className="whitespace-nowrap">{row.original.phone}</span> },
    { id: 'designation', header: () => sortHeader('Designation', 'designation'), cell: ({ row }) => row.original.designation },
    { id: 'sector', header: () => sortHeader('Sector', 'sector'), cell: ({ row }) => <span className="line-clamp-2">{row.original.sector?.label}</span> },
    { id: 'organisationName', header: () => sortHeader('Organisation', 'organisationName'), cell: ({ row }) => <span className="line-clamp-2">{row.original.organisationName}</span> },
    { id: 'lga', header: () => sortHeader('LGA', 'lga'), cell: ({ row }) => row.original.lga?.label },
    { id: 'createdAt', header: () => sortHeader('Registered', 'createdAt'), cell: ({ row }) => <span className="whitespace-nowrap text-xs">{formatDateTime(row.original.createdAt)}</span> },
    { id: 'checkedIn', header: () => sortHeader('Check-in', 'checkedIn'), cell: ({ row }) => row.original.checkedIn ? <Badge variant="gold" title={formatDateTime(row.original.checkedInAt)}>Checked in</Badge> : <Badge variant="outline">Pending</Badge> },
    { id: 'status', header: () => sortHeader('Status', 'status'), cell: ({ row }) => <StatusBadge p={row.original} /> },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [params.sort, params.order]);

  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (r) => r.id,
    state: { rowSelection, columnVisibility: visibility },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    enableRowSelection: can(P.PARTICIPANTS_BULK) || can(P.EXPORTS_RUN),
  });

  const filters: ParticipantFilters = { q: params.q, sectorIds: params.sectorIds, lgaIds: params.lgaIds, organisationIds: params.organisationIds, organisation: params.organisation, status: params.status, source: params.source, checkedIn: params.checkedIn, from: params.from, to: params.to, archived: params.archived };
  const activeFilterCount = [params.sectorIds?.length, params.lgaIds?.length, params.organisationIds?.length, params.organisation, params.status?.length, params.source, params.checkedIn, params.from, params.to, params.archived].filter(Boolean).length;

  const runBulk = async (action: string, status?: string) => {
    const label = action === 'archive' ? 'Archive' : action === 'restore' ? 'Restore' : action === 'check_in' ? 'Check in' : `Mark as ${status?.toLowerCase()}`;
    if (!(await confirm({ title: `${label} ${selectedIds.length} participant${selectedIds.length === 1 ? '' : 's'}?`, description: action === 'archive' ? 'Archived records are hidden from lists and exports but kept for audit; they can be restored.' : undefined, destructive: action === 'archive', confirmLabel: label }))) return;
    try {
      const r = await bulk.mutateAsync({ ids: selectedIds, action, status });
      if (r.failed.length) toast.warning(`${r.succeeded} succeeded, ${r.failed.length} failed: ${r.failed[0].reason}`);
      else toast.success(`${r.succeeded} record${r.succeeded === 1 ? '' : 's'} updated`);
      setRowSelection({});
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Participants"
        description={meta ? `${meta.total.toLocaleString()} record${meta.total === 1 ? '' : 's'} match the current filters.` : 'Registered stakeholders.'}
        actions={
          <>
            {can(P.EXPORTS_RUN) && <ExportMenu filters={filters} selectedIds={selectedIds} total={meta?.total} />}
            {can(P.PARTICIPANTS_CREATE) && <Button asChild><Link to="/admin/participants/new"><Plus /> Register participant</Link></Button>}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, reg. no., email, phone, organisation…" className="h-10 pl-9" aria-label="Search participants" data-testid="participant-search" />
            {search && <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground" onClick={() => setSearch('')} aria-label="Clear search"><X className="h-4 w-4" /></button>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={showFilters || activeFilterCount ? 'secondary' : 'outline'} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              <Filter /> Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline"><Columns3 /> Columns</Button></DropdownMenuTrigger>
              <DropdownMenuContent>
                {table.getAllLeafColumns().filter((c) => c.getCanHide()).map((c) => (
                  <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(!!v)} onSelect={(e) => e.preventDefault()}>
                    {{ registrationNumber: 'Reg. No.', name: 'Full name', createdAt: 'Registered', organisationName: 'Organisation', checkedIn: 'Check-in', lga: 'LGA' }[c.id] ?? c.id.charAt(0).toUpperCase() + c.id.slice(1)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
            <MultiSelect label="Sector" options={options.data?.sectors ?? []} value={params.sectorIds ?? []} onChange={(v) => update({ sectorIds: v })} />
            <MultiSelect label="LGA" options={options.data?.lgas ?? []} value={params.lgaIds ?? []} onChange={(v) => update({ lgaIds: v })} />
            <MultiSelect label="Organisation (listed)" options={options.data?.organisations ?? []} value={params.organisationIds ?? []} onChange={(v) => update({ organisationIds: v })} />
            <Input className="h-9 w-48" placeholder="Organisation contains…" defaultValue={params.organisation} onBlur={(e) => update({ organisation: e.target.value || undefined })} aria-label="Organisation contains" />
            <NativeSelect className="h-9 w-36" value={params.checkedIn ?? ''} onChange={(e) => update({ checkedIn: e.target.value || undefined })} aria-label="Check-in status">
              <option value="">Any check-in</option><option value="true">Checked in</option><option value="false">Not checked in</option>
            </NativeSelect>
            <NativeSelect className="h-9 w-40" value={params.status?.[0] ?? ''} onChange={(e) => update({ status: e.target.value ? [e.target.value] : [] })} aria-label="Registration status">
              <option value="">Any status</option><option value="REGISTERED">Registered</option><option value="CANCELLED">Cancelled</option><option value="DUPLICATE">Duplicate</option>
            </NativeSelect>
            <NativeSelect className="h-9 w-36" value={params.source ?? ''} onChange={(e) => update({ source: e.target.value || undefined })} aria-label="Source">
              <option value="">Any source</option><option value="PUBLIC">Public form</option><option value="ADMIN">Manual</option>
            </NativeSelect>
            <label className="flex flex-col text-xs text-muted-foreground">Registered from<Input type="date" className="h-9 w-40" value={params.from ?? ''} onChange={(e) => update({ from: e.target.value || undefined })} /></label>
            <label className="flex flex-col text-xs text-muted-foreground">to<Input type="date" className="h-9 w-40" value={params.to ?? ''} onChange={(e) => update({ to: e.target.value || undefined })} /></label>
            {can(P.PARTICIPANTS_DELETE) && (
              <NativeSelect className="h-9 w-40" value={params.archived ?? ''} onChange={(e) => update({ archived: e.target.value || undefined })} aria-label="Archived records">
                <option value="">Active records</option><option value="only">Archived only</option><option value="include">Active + archived</option>
              </NativeSelect>
            )}
            {activeFilterCount > 0 && <Button variant="ghost" size="sm" onClick={() => update({ sectorIds: [], lgaIds: [], organisationIds: [], organisation: undefined, status: [], source: undefined, checkedIn: undefined, from: undefined, to: undefined, archived: undefined })}>Clear filters</Button>}
          </div>
        )}
      </Card>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm" role="region" aria-label="Bulk actions">
          <span className="font-medium">{selectedIds.length} selected</span>
          {can(P.PARTICIPANTS_BULK) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline" loading={bulk.isPending}>Bulk actions</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Apply to selection</DropdownMenuLabel>
                {can(P.CHECKIN_PERFORM) && <DropdownMenuItem onSelect={() => void runBulk('check_in')}>Check in</DropdownMenuItem>}
                {can(P.PARTICIPANTS_UPDATE) && <DropdownMenuItem onSelect={() => void runBulk('set_status', 'REGISTERED')}>Mark registered</DropdownMenuItem>}
                {can(P.PARTICIPANTS_UPDATE) && <DropdownMenuItem onSelect={() => void runBulk('set_status', 'CANCELLED')}>Mark cancelled</DropdownMenuItem>}
                {can(P.PARTICIPANTS_DELETE) && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => void runBulk('archive')} className="text-destructive">Archive</DropdownMenuItem><DropdownMenuItem onSelect={() => void runBulk('restore')}>Restore</DropdownMenuItem></>}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button size="sm" variant="ghost" onClick={() => setRowSelection({})}>Clear selection</Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* Phones: one card per participant, with a sort selector instead of column headers. */}
        <div className={cn('md:hidden', isFetching && !isLoading && 'opacity-60')}>
          <div className="flex items-center gap-2 border-b p-3">
            {(can(P.PARTICIPANTS_BULK) || can(P.EXPORTS_RUN)) && (
              <Checkbox aria-label="Select all on page" checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false} onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)} />
            )}
            <NativeSelect className="h-9 flex-1" value={`${params.sort}:${params.order}`} onChange={(e) => { const [sort, order] = e.target.value.split(':'); update({ sort, order: order as 'asc' | 'desc' }); }} aria-label="Sort participants">
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="registrationNumber:asc">Registration number</option>
              <option value="organisationName:asc">Organisation A–Z</option>
            </NativeSelect>
          </div>
          {isLoading ? (
            <div className="space-y-2 p-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
          ) : rows.length === 0 ? (
            <div className="p-6">{isError ? <p className="text-center text-destructive">{errorMessage(error)}</p> : <EmptyState title="No participants found" description={params.q || activeFilterCount ? 'Try a different search or clear the filters.' : 'Registrations will appear here as they arrive.'} />}</div>
          ) : (
            <ul className="divide-y">
              {table.getRowModel().rows.map((r) => {
                const p = r.original;
                return (
                  <li key={r.id} className={cn('flex gap-3 p-3', r.getIsSelected() && 'bg-primary/5', p.deletedAt && 'opacity-60')} data-testid="participant-card">
                    {r.getCanSelect() && <Checkbox className="mt-1" aria-label={`Select ${p.fullName}`} checked={r.getIsSelected()} onCheckedChange={(v) => r.toggleSelected(!!v)} />}
                    <Link to={`/admin/participants/${p.id}`} className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="font-medium leading-snug">{[p.title, p.fullName].filter(Boolean).join(' ')}</span>
                        <StatusBadge p={p} />
                      </span>
                      <span className="block font-mono text-xs font-semibold">{p.registrationNumber}</span>
                      <span className="mt-0.5 block truncate text-sm text-muted-foreground">{p.designation} · {p.organisationName}</span>
                      <span className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate">{p.lga?.label} · {formatDateTime(p.createdAt)}</span>
                        {p.checkedIn ? <Badge variant="gold">Checked in</Badge> : <Badge variant="outline">Pending</Badge>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={cn('hidden overflow-x-auto transition-opacity md:block', isFetching && !isLoading && 'opacity-60')}>
          <table className="w-full min-w-[900px] text-sm" data-testid="participants-table">
            <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>{hg.headers.map((h) => <th key={h.id} className="px-3 py-2.5 font-medium">{flexRender(h.column.columnDef.header, h.getContext())}</th>)}</tr>
              ))}
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => <tr key={i} className="border-t"><td colSpan={columns.length} className="px-3 py-2.5"><Skeleton className="h-5" /></td></tr>)
              ) : rows.length === 0 ? (
                <tr><td colSpan={columns.length} className="p-6">{isError ? <p className="text-center text-destructive">{errorMessage(error)}</p> : <EmptyState title="No participants found" description={params.q || activeFilterCount ? 'Try a different search or clear the filters.' : 'Registrations will appear here as they arrive.'} />}</td></tr>
              ) : (
                table.getRowModel().rows.map((r) => (
                  <tr key={r.id} onClick={() => navigate(`/admin/participants/${r.original.id}`)} className={cn('cursor-pointer border-t hover:bg-accent/50', r.getIsSelected() && 'bg-primary/5', r.original.deletedAt && 'opacity-60')} data-testid="participant-row">
                    {r.getVisibleCells().map((c) => <td key={c.id} className="px-3 py-2.5 align-top">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {meta && (
          <div className="flex flex-col items-center justify-between gap-2 border-t px-3 py-2 text-sm sm:flex-row">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Rows per page</span>
              <NativeSelect className="h-8 w-20 py-0" value={params.pageSize} onChange={(e) => update({ pageSize: Number(e.target.value) })} aria-label="Rows per page">
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </NativeSelect>
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-muted-foreground">Page {meta.page} of {meta.totalPages}</span>
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={meta.page <= 1} onClick={() => update({ page: meta.page - 1 })} aria-label="Previous page"><ChevronLeft /></Button>
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={meta.page >= meta.totalPages} onClick={() => update({ page: meta.page + 1 })} aria-label="Next page"><ChevronRight /></Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
