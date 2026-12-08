import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Sheet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { exportParticipants, type ExportFormat, type ParticipantFilters } from './queries';

export function ExportMenu({ filters, selectedIds, total }: { filters: ParticipantFilters; selectedIds: string[]; total?: number }) {
  const [busy, setBusy] = useState(false);
  const run = async (format: ExportFormat, scope: 'filtered' | 'selected', report: 'participants' | 'checkins' = 'participants') => {
    setBusy(true);
    const id = toast.loading(`Preparing ${format.toUpperCase()} export…`);
    try {
      const name = await exportParticipants(format, scope === 'selected' ? { ids: selectedIds, archived: 'include' } : filters, report);
      toast.success(`Downloaded ${name}`, { id });
    } catch (e) {
      toast.error(errorMessage(e), { id });
    } finally {
      setBusy(false);
    }
  };
  const item = (format: ExportFormat, scope: 'filtered' | 'selected', report: 'participants' | 'checkins' = 'participants') => {
    const Icon = format === 'pdf' ? FileText : format === 'xlsx' ? FileSpreadsheet : Sheet;
    return (
      <DropdownMenuItem key={`${format}-${scope}-${report}`} onSelect={() => void run(format, scope, report)} data-testid={`export-${scope}-${report}-${format}`}>
        <Icon /> {format === 'xlsx' ? 'Excel (.xlsx)' : format.toUpperCase()}
      </DropdownMenuItem>
    );
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" loading={busy} data-testid="export-menu"><Download /> Export</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel>All filtered records{total !== undefined ? ` (${total})` : ''}</DropdownMenuLabel>
        {(['csv', 'xlsx', 'pdf'] as const).map((f) => item(f, 'filtered'))}
        {selectedIds.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Selected records ({selectedIds.length})</DropdownMenuLabel>
            {(['csv', 'xlsx', 'pdf'] as const).map((f) => item(f, 'selected'))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Check-in report (filtered)</DropdownMenuLabel>
        {(['xlsx', 'pdf'] as const).map((f) => item(f, 'filtered', 'checkins'))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
