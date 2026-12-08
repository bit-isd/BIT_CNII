import { Command } from 'cmdk';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Option } from '@/types';
import { Popover, PopoverContent, PopoverTrigger } from './primitives';

/** Compact searchable multi-select used for table filters. */
export function MultiSelect({ label, options, value, onChange }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn('focus-ring inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-sm', value.length && 'border-primary text-primary')}>
          {label}{value.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{value.length}</span>}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <Command>
          <Command.Input placeholder={`Search ${label.toLowerCase()}…`} className="h-10 w-full border-b bg-transparent px-3 text-sm outline-none" />
          <Command.List className="max-h-64 overflow-y-auto p-1">
            <Command.Empty className="p-3 text-center text-sm text-muted-foreground">No matches</Command.Empty>
            {options.map((o) => (
              <Command.Item key={o.id} value={`${o.label} ${o.id}`} onSelect={() => toggle(o.id)} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm data-[selected=true]:bg-accent">
                <span className={cn('flex h-4 w-4 items-center justify-center rounded border', value.includes(o.id) && 'border-primary bg-primary text-primary-foreground')}>{value.includes(o.id) && <Check className="h-3 w-3" />}</span>
                {o.label}
              </Command.Item>
            ))}
          </Command.List>
          {value.length > 0 && <button type="button" onClick={() => onChange([])} className="w-full border-t p-2 text-sm text-primary hover:bg-accent">Clear</button>}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
