import { useState } from 'react';
import { FileSpreadsheet, FileText, Sheet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/form-controls';
import { MultiSelect } from '@/components/ui/multi-select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives';
import { exportParticipants, useAdminFormOptions, type ExportFormat, type ParticipantFilters } from '@/features/participants/queries';
import { PageHeader } from '@/layouts/AdminLayout';
import { errorMessage } from '@/lib/api';

interface Preset {
  id: string;
  title: string;
  description: string;
  filters: ParticipantFilters;
  report: 'participants' | 'checkins';
  formats: ExportFormat[];
}

const PRESETS: Preset[] = [
  { id: 'all', title: 'Full participant register', description: 'Every active registration with contact and organisation details.', filters: {}, report: 'participants', formats: ['xlsx', 'csv', 'pdf'] },
  { id: 'attended', title: 'Attendance list', description: 'Participants who have checked in, with check-in time and officer.', filters: { checkedIn: 'true' }, report: 'checkins', formats: ['xlsx', 'pdf'] },
  { id: 'absent', title: 'Registered but not checked in', description: 'Useful for follow-up after the event.', filters: { checkedIn: 'false', status: ['REGISTERED'] }, report: 'participants', formats: ['xlsx', 'csv', 'pdf'] },
  { id: 'manual', title: 'Manual registrations', description: 'Records created by administrators (walk-ins, assisted registration).', filters: { source: 'ADMIN' }, report: 'participants', formats: ['xlsx', 'csv'] },
];

const ICON = { csv: Sheet, xlsx: FileSpreadsheet, pdf: FileText };
const LABEL = { csv: 'CSV', xlsx: 'Excel', pdf: 'PDF' };

export function ReportsPage() {
  const options = useAdminFormOptions();
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState<ParticipantFilters & { report: 'participants' | 'checkins' }>({ report: 'participants', sectorIds: [], lgaIds: [], organisationIds: [] });

  const run = async (key: string, format: ExportFormat, filters: ParticipantFilters, report: 'participants' | 'checkins') => {
    setBusy(key);
    const id = toast.loading('Generating report…');
    try {
      const name = await exportParticipants(format, filters, report);
      toast.success(`Downloaded ${name}`, { id });
    } catch (e) {
      toast.error(errorMessage(e), { id });
    } finally {
      setBusy(null);
    }
  };

  const { report, ...customFilters } = custom;
  return (
    <div className="space-y-6">
      <PageHeader title="Reports & exports" description="Exports include every record matching the filters (not just the current page). All exports are recorded in the audit log." />
      <div className="grid gap-4 md:grid-cols-2">
        {PRESETS.map((p) => (
          <Card key={p.id}>
            <CardHeader><CardTitle>{p.title}</CardTitle><CardDescription>{p.description}</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {p.formats.map((f) => {
                const Icon = ICON[f];
                return <Button key={f} variant="outline" size="sm" loading={busy === `${p.id}-${f}`} disabled={!!busy} onClick={() => void run(`${p.id}-${f}`, f, p.filters, p.report)} data-testid={`report-${p.id}-${f}`}><Icon /> {LABEL[f]}</Button>;
              })}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Custom report</CardTitle><CardDescription>Combine filters, then choose a format.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <MultiSelect label="Sector" options={options.data?.sectors ?? []} value={custom.sectorIds ?? []} onChange={(v) => setCustom({ ...custom, sectorIds: v })} />
            <MultiSelect label="LGA" options={options.data?.lgas ?? []} value={custom.lgaIds ?? []} onChange={(v) => setCustom({ ...custom, lgaIds: v })} />
            <MultiSelect label="Organisation" options={options.data?.organisations ?? []} value={custom.organisationIds ?? []} onChange={(v) => setCustom({ ...custom, organisationIds: v })} />
            <NativeSelect className="h-9 w-40" value={custom.checkedIn ?? ''} onChange={(e) => setCustom({ ...custom, checkedIn: e.target.value || undefined })} aria-label="Check-in status">
              <option value="">Any check-in</option><option value="true">Checked in</option><option value="false">Not checked in</option>
            </NativeSelect>
            <NativeSelect className="h-9 w-40" value={custom.status?.[0] ?? ''} onChange={(e) => setCustom({ ...custom, status: e.target.value ? [e.target.value] : [] })} aria-label="Status">
              <option value="">Any status</option><option value="REGISTERED">Registered</option><option value="CANCELLED">Cancelled</option><option value="DUPLICATE">Duplicate</option>
            </NativeSelect>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div><Label htmlFor="rf">Registered from</Label><Input id="rf" type="date" className="h-9" value={custom.from ?? ''} onChange={(e) => setCustom({ ...custom, from: e.target.value || undefined })} /></div>
            <div><Label htmlFor="rt">to</Label><Input id="rt" type="date" className="h-9" value={custom.to ?? ''} onChange={(e) => setCustom({ ...custom, to: e.target.value || undefined })} /></div>
            <div><Label htmlFor="rk">Layout</Label>
              <NativeSelect id="rk" className="h-9 w-56" value={report} onChange={(e) => setCustom({ ...custom, report: e.target.value as 'participants' | 'checkins' })}>
                <option value="participants">Participant register</option><option value="checkins">Check-in report</option>
              </NativeSelect>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {(['xlsx', 'csv', 'pdf'] as const).map((f) => {
              const Icon = ICON[f];
              return <Button key={f} loading={busy === `custom-${f}`} disabled={!!busy} onClick={() => void run(`custom-${f}`, f, customFilters, report)}><Icon /> Export {LABEL[f]}</Button>;
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
