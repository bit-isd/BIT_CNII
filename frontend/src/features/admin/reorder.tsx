import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Keyboard-accessible up/down reordering (no drag-and-drop dependency). */
export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export function ReorderButtons({ index, count, onMove, label, disabled }: { index: number; count: number; onMove: (delta: -1 | 1) => void; label: string; disabled?: boolean }) {
  return (
    <div className="flex flex-col">
      <Button type="button" size="icon" variant="ghost" className="h-6 w-6" disabled={disabled || index === 0} onClick={() => onMove(-1)} aria-label={`Move ${label} up`}><ArrowUp className="h-3.5 w-3.5" /></Button>
      <Button type="button" size="icon" variant="ghost" className="h-6 w-6" disabled={disabled || index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${label} down`}><ArrowDown className="h-3.5 w-3.5" /></Button>
    </div>
  );
}
