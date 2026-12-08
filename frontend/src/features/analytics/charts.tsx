import { useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Table2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Skeleton } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

/** Single-series charts use the brand green (validated for contrast on light and dark surfaces). */
const SERIES = 'hsl(var(--primary))';
const GRID = 'hsl(var(--border))';
const AXIS = 'hsl(var(--muted-foreground))';

function TooltipBox({ active, payload, label, unit = 'registrations' }: { active?: boolean; payload?: { value: number; payload: Record<string, unknown> }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-0.5 font-semibold">{label ?? String(row.label ?? '')}</p>
      <p><span className="tabular-nums font-semibold">{payload[0].value.toLocaleString()}</span> {unit}</p>
      {typeof row.checkedIn === 'number' && <p className="text-muted-foreground">{row.checkedIn.toLocaleString()} checked in</p>}
      {typeof row.cumulative === 'number' && <p className="text-muted-foreground">{row.cumulative.toLocaleString()} total to date</p>}
    </div>
  );
}

export function ChartCard({ title, description, loading, empty, table, children, className }: { title: string; description?: string; loading?: boolean; empty?: boolean; table: ReactNode; children: ReactNode; className?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex rounded-md border p-0.5" role="group" aria-label={`${title} view`}>
          <button type="button" onClick={() => setView('chart')} aria-pressed={view === 'chart'} className={cn('rounded p-1.5', view === 'chart' && 'bg-accent')} title="Chart view"><BarChart3 className="h-4 w-4" /><span className="sr-only">Chart</span></button>
          <button type="button" onClick={() => setView('table')} aria-pressed={view === 'table'} className={cn('rounded p-1.5', view === 'table' && 'bg-accent')} title="Table view"><Table2 className="h-4 w-4" /><span className="sr-only">Table</span></button>
        </div>
      </CardHeader>
      <CardContent className="flex-1">
        {loading ? <Skeleton className="h-64 w-full" /> : empty ? <EmptyState title="No data yet" description="Charts fill in as registrations arrive." /> : view === 'chart' ? children : <div className="max-h-72 overflow-auto">{table}</div>}
      </CardContent>
    </Card>
  );
}

export function SimpleTable({ rows, cols }: { rows: Record<string, unknown>[]; cols: { key: string; label: string; numeric?: boolean }[] }) {
  return (
    <table className="w-full text-sm">
      <thead className="sticky top-0 bg-card">
        <tr className="border-b text-left text-muted-foreground">{cols.map((c) => <th key={c.key} className={cn('py-2 pr-3 font-medium', c.numeric && 'text-right')}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b last:border-0">{cols.map((c) => <td key={c.key} className={cn('py-1.5 pr-3', c.numeric && 'text-right tabular-nums')}>{String(r[c.key] ?? '')}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

/** Horizontal bars sorted by value, labelled at the bar end (good for long category names). */
export function RankedBars({ data, max = 12 }: { data: { label: string; count: number; checkedIn?: number }[]; max?: number }) {
  const rows = data.slice(0, max).map((d) => ({ ...d, short: d.label.length > 34 ? d.label.slice(0, 32) + '…' : d.label }));
  const height = Math.max(160, rows.length * 34 + 20);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 4 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="short" width={150} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'hsl(var(--accent))' }} content={<TooltipBox />} />
          <Bar dataKey="count" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" style={{ fill: 'hsl(var(--foreground))', fontSize: 11, fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendArea({ data }: { data: { day: string; count: number; cumulative: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: new Date(`${d.day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SERIES} stopOpacity={0.25} />
              <stop offset="100%" stopColor={SERIES} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
          <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<TooltipBox />} cursor={{ stroke: AXIS, strokeDasharray: '3 3' }} />
          <Area type="monotone" dataKey="count" stroke={SERIES} strokeWidth={2} fill="url(#trendFill)" dot={rows.length < 20 ? { r: 4, fill: SERIES, stroke: 'hsl(var(--card))', strokeWidth: 2 } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ColumnBars({ data, unit }: { data: { label: string; count: number }[]; unit: string }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: -16 }} barCategoryGap={4}>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'hsl(var(--accent))' }} content={<TooltipBox unit={unit} />} />
          <Bar dataKey="count" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatTile({ label, value, hint, icon, tone }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'default' | 'gold' }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        {icon && <span className={cn('rounded-md p-1.5', tone === 'gold' ? 'bg-gold/15 text-[hsl(40_80%_30%)] dark:text-gold' : 'bg-primary/10 text-primary')}>{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

/** Check-in progress meter: one bar, labelled, no colour-only meaning. */
export function Meter({ value, total, label }: { value: number; total: number; label: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="font-semibold tabular-nums">{value.toLocaleString()} / {total.toLocaleString()} ({pct}%)</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label={label}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
