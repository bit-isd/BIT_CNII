import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CalendarDays, CheckCircle2, Clock, MapPin, UserCheck, UserCog, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/form-controls';
import { Badge, Card } from '@/components/ui/primitives';
import { P, useAuth } from '@/features/auth/auth';
import { ChartCard, ColumnBars, Meter, RankedBars, SimpleTable, StatTile, TrendArea } from '@/features/analytics/charts';
import { useBreakdowns, useDashboard, type Range } from '@/features/analytics/queries';
import { PageHeader } from '@/layouts/AdminLayout';
import { formatDate, lagosYmd } from '@/lib/utils';

export function DateRangeFilter({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const today = lagosYmd();
  const presets: { label: string; r: Range }[] = [
    { label: 'All time', r: {} },
    { label: 'Today', r: { from: today, to: today } },
    { label: 'Last 7 days', r: { from: lagosYmd(new Date(Date.now() - 6 * 86400_000)), to: today } },
  ];
  return (
    <div className="flex flex-wrap items-end gap-2">
      {presets.map((p) => (
        <Button key={p.label} size="sm" variant={value.from === p.r.from && value.to === p.r.to ? 'default' : 'outline'} onClick={() => onChange(p.r)}>{p.label}</Button>
      ))}
      <div className="flex items-end gap-1">
        <div><Label htmlFor="range-from" className="sr-only">From</Label><Input id="range-from" type="date" className="h-9 w-[9.5rem]" value={value.from ?? ''} max={value.to ?? today} onChange={(e) => onChange({ ...value, from: e.target.value || undefined })} /></div>
        <span className="pb-2 text-muted-foreground">–</span>
        <div><Label htmlFor="range-to" className="sr-only">To</Label><Input id="range-to" type="date" className="h-9 w-[9.5rem]" value={value.to ?? ''} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value || undefined })} /></div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { can, user } = useAuth();
  const [range, setRange] = useState<Range>({});
  const dash = useDashboard(range);
  const charts = useBreakdowns(range, can(P.ANALYTICS_VIEW));
  const k = dash.data?.kpis;
  const b = charts.data;
  const filtered = !!(range.from || range.to);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.fullName.split(' ')[0] ?? ''}`}
        description={dash.data ? <>{dash.data.event.shortTitle} · {formatDate(dash.data.event.startsAt)} · Registration <Badge variant={dash.data.event.registrationState === 'OPEN' ? 'success' : 'warning'}>{dash.data.event.registrationState.replace(/_/g, ' ').toLowerCase()}</Badge></> : 'Loading…'}
        actions={<DateRangeFilter value={range} onChange={setRange} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="kpis">
        <StatTile label={filtered ? 'Registered (in range)' : 'Total registered'} value={k?.totalRegistered.toLocaleString() ?? '—'} icon={<Users className="h-4 w-4" />} hint={k ? `${k.manualRegistrations} added manually` : undefined} />
        <StatTile label="Registrations today" value={k?.registrationsToday.toLocaleString() ?? '—'} icon={<CalendarDays className="h-4 w-4" />} hint={k ? `${k.registrationsThisWeek} this week` : undefined} />
        <StatTile label="Checked in" value={k?.checkedIn.toLocaleString() ?? '—'} icon={<UserCheck className="h-4 w-4" />} hint={k ? `${k.checkInRate}% of registered` : undefined} tone="gold" />
        <StatTile label="Pending check-in" value={k?.pendingCheckIns.toLocaleString() ?? '—'} icon={<Clock className="h-4 w-4" />} />
        <StatTile label="Stakeholder sectors" value={k?.sectorsRepresented ?? '—'} icon={<Building2 className="h-4 w-4" />} hint="represented" />
        <StatTile label="LGAs" value={k?.lgasRepresented ?? '—'} icon={<MapPin className="h-4 w-4" />} hint="represented" />
        <StatTile label="Organisations" value={k?.organisationsRepresented ?? '—'} icon={<CheckCircle2 className="h-4 w-4" />} hint="represented" />
        <StatTile label="Active admin users" value={k?.activeAdminUsers ?? '—'} icon={<UserCog className="h-4 w-4" />} hint={k && (k.cancelled || k.duplicates) ? `${k.cancelled} cancelled · ${k.duplicates} duplicates` : undefined} />
      </div>

      {k && (
        <Card className="p-5"><Meter value={k.checkedIn} total={k.totalRegistered} label="Event-day check-in progress" /></Card>
      )}

      {can(P.ANALYTICS_VIEW) && (
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="Registrations over time" description="New registrations per day (WAT)" loading={charts.isLoading} empty={!b?.trend.length} className="xl:col-span-2"
            table={<SimpleTable rows={b?.trend ?? []} cols={[{ key: 'day', label: 'Date' }, { key: 'count', label: 'New', numeric: true }, { key: 'cumulative', label: 'Cumulative', numeric: true }]} />}>
            {b && <TrendArea data={b.trend} />}
          </ChartCard>
          <ChartCard title="By stakeholder sector" loading={charts.isLoading} empty={!b?.bySector.length}
            table={<SimpleTable rows={b?.bySector ?? []} cols={[{ key: 'label', label: 'Sector' }, { key: 'count', label: 'Registered', numeric: true }, { key: 'checkedIn', label: 'Checked in', numeric: true }]} />}>
            {b && <RankedBars data={b.bySector} />}
          </ChartCard>
          <ChartCard title="By LGA" description="Top 12" loading={charts.isLoading} empty={!b?.byLga.length}
            table={<SimpleTable rows={b?.byLga ?? []} cols={[{ key: 'label', label: 'LGA' }, { key: 'count', label: 'Registered', numeric: true }, { key: 'checkedIn', label: 'Checked in', numeric: true }]} />}>
            {b && <RankedBars data={b.byLga} />}
          </ChartCard>
        </div>
      )}
      {can(P.ANALYTICS_VIEW) && <div className="text-right"><Button asChild variant="outline" size="sm"><Link to="/admin/analytics">Full analytics →</Link></Button></div>}
    </div>
  );
}

export function AnalyticsPage() {
  const [range, setRange] = useState<Range>({});
  const q = useBreakdowns(range);
  const b = q.data;
  const hours = (b?.checkInByHour ?? []).map((h) => ({ label: h.hour.slice(11, 16), count: h.count }));
  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="All figures are calculated live from registration records (active, non-archived)." actions={<DateRangeFilter value={range} onChange={setRange} />} />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Registrations over time" loading={q.isLoading} empty={!b?.trend.length} className="xl:col-span-2"
          table={<SimpleTable rows={b?.trend ?? []} cols={[{ key: 'day', label: 'Date' }, { key: 'count', label: 'New', numeric: true }, { key: 'cumulative', label: 'Cumulative', numeric: true }]} />}>
          {b && <TrendArea data={b.trend} />}
        </ChartCard>
        <ChartCard title="By stakeholder sector" loading={q.isLoading} empty={!b?.bySector.length}
          table={<SimpleTable rows={b?.bySector ?? []} cols={[{ key: 'label', label: 'Sector' }, { key: 'count', label: 'Registered', numeric: true }, { key: 'checkedIn', label: 'Checked in', numeric: true }]} />}>
          {b && <RankedBars data={b.bySector} />}
        </ChartCard>
        <ChartCard title="By LGA" loading={q.isLoading} empty={!b?.byLga.length}
          table={<SimpleTable rows={b?.byLga ?? []} cols={[{ key: 'label', label: 'LGA' }, { key: 'count', label: 'Registered', numeric: true }, { key: 'checkedIn', label: 'Checked in', numeric: true }]} />}>
          {b && <RankedBars data={b.byLga} max={22} />}
        </ChartCard>
        <ChartCard title="Top organisations" description="Top 25 by registrations" loading={q.isLoading} empty={!b?.byOrganisation.length}
          table={<SimpleTable rows={b?.byOrganisation ?? []} cols={[{ key: 'label', label: 'Organisation' }, { key: 'count', label: 'Registered', numeric: true }, { key: 'checkedIn', label: 'Checked in', numeric: true }]} />}>
          {b && <RankedBars data={b.byOrganisation} max={15} />}
        </ChartCard>
        <ChartCard title="Check-ins by hour" description="Event day arrivals (WAT)" loading={q.isLoading} empty={!hours.length}
          table={<SimpleTable rows={b?.checkInByHour ?? []} cols={[{ key: 'hour', label: 'Hour' }, { key: 'count', label: 'Check-ins', numeric: true }]} />}>
          <ColumnBars data={hours} unit="check-ins" />
        </ChartCard>
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Registration distribution</h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {(b?.statusDistribution ?? []).map((s) => <div key={s.status} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{s.status.toLowerCase()}</p><p className="text-xl font-bold tabular-nums">{s.count}</p></div>)}
            {(b?.bySource ?? []).map((s) => <div key={s.source} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{s.source === 'PUBLIC' ? 'Public form' : 'Manual (admin)'}</p><p className="text-xl font-bold tabular-nums">{s.count}</p></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}
