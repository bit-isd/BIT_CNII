import { useEffect, useState } from 'react';
import { CalendarCheck, Radio } from 'lucide-react';
import { lagosYmd } from '@/lib/utils';

export type CountdownPhase = 'before' | 'today' | 'live' | 'ended';

export interface CountdownState {
  phase: CountdownPhase;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Pure calculation (exported for tests). Instants are absolute, so the result is correct in any
 * browser timezone; "today" is decided by the event's Africa/Lagos calendar date.
 */
export function computeCountdown(now: Date, target: Date, endsAt: Date): CountdownState {
  const diff = target.getTime() - now.getTime();
  if (now >= endsAt) return { phase: 'ended', days: 0, hours: 0, minutes: 0, seconds: 0 };
  if (diff <= 0) return { phase: 'live', days: 0, hours: 0, minutes: 0, seconds: 0 };
  const s = Math.floor(diff / 1000);
  return {
    phase: lagosYmd(now) === lagosYmd(target) ? 'today' : 'before',
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

export function Countdown({ target, endsAt }: { target: string; endsAt: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const c = computeCountdown(now, new Date(target), new Date(endsAt));

  if (c.phase === 'live') {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-3 font-semibold text-gold-foreground" role="status" data-testid="countdown-live">
        <Radio className="h-5 w-5 animate-pulse" aria-hidden /> The meeting is underway today.
      </div>
    );
  }
  if (c.phase === 'ended') {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-3 font-semibold" role="status" data-testid="countdown-ended">
        <CalendarCheck className="h-5 w-5" aria-hidden /> This event has ended. Thank you to all participants.
      </div>
    );
  }
  const units: [number, string][] = [
    [c.days, c.days === 1 ? 'Day' : 'Days'],
    [c.hours, 'Hours'],
    [c.minutes, 'Minutes'],
    [c.seconds, 'Seconds'],
  ];
  return (
    <div data-testid="countdown">
      {c.phase === 'today' && <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-ogun-gold">Today — see you at the venue</p>}
      <div className="grid max-w-md grid-cols-4 gap-2 sm:gap-3" role="timer" aria-live="off" aria-label={`${c.days} days, ${c.hours} hours, ${c.minutes} minutes until the event starts`}>
        {units.map(([v, label]) => (
          <div key={label} className="rounded-lg border border-white/15 bg-white/10 px-2 py-3 text-center backdrop-blur-sm">
            <div className="text-2xl font-bold tabular-nums sm:text-3xl">{String(v).padStart(2, '0')}</div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-white/75 sm:text-xs">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
