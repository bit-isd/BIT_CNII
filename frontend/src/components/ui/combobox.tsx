import { useState } from 'react';
import { Command } from 'cmdk';
import { Check, ChevronsUpDown, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Option } from '@/types';
import { Popover, PopoverContent, PopoverTrigger } from './primitives';

interface ComboboxProps {
  id?: string;
  options: Option[];
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  invalid?: boolean;
  describedBy?: string;
  /** Show an extra row at the end (e.g. "My organisation isn't listed"). */
  extraAction?: { label: string; onSelect: () => void };
  disabled?: boolean;
  grouped?: boolean;
}

/** Searchable single-select dropdown (keyboard and touch accessible). */
export function Combobox({
  id, options, value, onChange, placeholder = 'Select…', searchPlaceholder = 'Search…', emptyText = 'No matches.', invalid, describedBy, extraAction, disabled, grouped,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  const groups = grouped ? Array.from(new Set(options.map((o) => o.group ?? ''))) : [''];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          className={cn(
            'focus-ring flex h-11 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left shadow-sm disabled:opacity-60 md:h-10 md:text-[0.9375rem]',
            invalid && 'border-destructive',
            !selected && 'text-muted-foreground',
          )}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[16rem]">
        <Command loop filter={(v, search) => (v.toLowerCase().includes(search.toLowerCase().trim()) ? 1 : 0)}>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
            <Command.Input placeholder={searchPlaceholder} className="h-11 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm" />
          </div>
          <Command.List className="max-h-[min(18rem,50dvh)] overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</Command.Empty>
            {groups.map((g) => (
              <Command.Group key={g || 'all'} heading={grouped ? g : undefined} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                {options
                  .filter((o) => !grouped || (o.group ?? '') === g)
                  .map((o) => (
                    <Command.Item
                      key={o.id}
                      value={`${o.label} ${o.group ?? ''} ${o.id}`}
                      onSelect={() => {
                        onChange(o.id);
                        setOpen(false);
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2.5 text-sm aria-selected:bg-accent data-[selected=true]:bg-accent"
                    >
                      <Check className={cn('h-4 w-4 shrink-0', o.id === value ? 'opacity-100 text-primary' : 'opacity-0')} aria-hidden />
                      <span>{o.label}</span>
                    </Command.Item>
                  ))}
              </Command.Group>
            ))}
            {extraAction && (
              <Command.Item
                value={`__extra__ ${extraAction.label}`}
                forceMount
                onSelect={() => {
                  extraAction.onSelect();
                  setOpen(false);
                }}
                className="mt-1 flex cursor-pointer items-center gap-2 rounded-sm border-t px-2 py-2.5 text-sm font-medium text-primary data-[selected=true]:bg-accent"
              >
                <Plus className="h-4 w-4" aria-hidden />
                {extraAction.label}
              </Command.Item>
            )}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
