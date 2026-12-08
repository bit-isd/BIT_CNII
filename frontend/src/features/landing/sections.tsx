import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, Clock, Coffee, Download, ExternalLink, FileText, Gavel, Landmark, MapPin, Mic, Navigation, ScrollText, Sparkles, Target, Users,
} from 'lucide-react';
import { Logo } from '@/components/brand';
import { DynamicIcon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { Countdown } from '@/features/registration/Countdown';
import { materialDownloadUrl, usePublicMaterials } from '@/features/public-queries';
import { cn, formatBytes, formatDate, formatHHmm, formatTime, lagosYmd } from '@/lib/utils';
import type { AgendaItem, AgendaKind, PublicEvent } from '@/types';

function SectionHeader({ kicker, title, intro, center }: { kicker: string; title: string; intro?: string; center?: boolean }) {
  return (
    <div className={cn('mb-8 max-w-3xl', center && 'mx-auto text-center')}>
      <p className="section-kicker">{kicker}</p>
      <h2 className="section-title">{title}</h2>
      <div className={cn('gold-rule mt-3', center && 'mx-auto')} />
      {intro && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{intro}</p>}
    </div>
  );
}

// ───────────── Hero ─────────────
export function Hero({ event }: { event: PublicEvent }) {
  return (
    <section id="home" className="relative overflow-hidden bg-ogun-green-dark text-white">
      {/* Subtle circuit-grid texture (pure CSS, no images) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '32px 32px' }}
        aria-hidden
      />
      <div className="container relative grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:py-20">
        <div>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full bg-white/95 p-1.5 shadow">
              <Logo which="ogun" size={36} />
              <Logo which="bit" size={36} />
              <Logo which="ncc" size={36} />
            </div>
            <Badge className="border-ogun-gold/40 bg-ogun-gold/15 text-ogun-gold">
              <Sparkles className="h-3 w-3" aria-hidden /> {event.participationNote}
            </Badge>
          </div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-ogun-gold">{event.shortTitle}</p>
          <h1 className="text-balance text-2xl font-extrabold leading-tight sm:text-4xl lg:text-[2.6rem]">{event.title}</h1>
          <p className="mt-4 text-lg font-medium text-ogun-gold sm:text-xl">
            <span className="sr-only">Theme: </span>“{event.theme}”
          </p>
          <p className="mt-4 max-w-2xl text-sm text-white/80 sm:text-base">{event.hostStatement}</p>

          <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
            <div className="flex items-start gap-2">
              <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-ogun-gold" aria-hidden />
              <div><dt className="sr-only">Date</dt><dd className="font-semibold">{formatDate(event.startsAt)}</dd></div>
            </div>
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-ogun-gold" aria-hidden />
              <div>
                <dt className="sr-only">Time</dt>
                <dd><span className="font-semibold">{formatTime(event.startsAt)} prompt</span><br /><span className="text-white/75">Arrival from {formatTime(event.arrivalAt)}</span></dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-ogun-gold" aria-hidden />
              <div><dt className="sr-only">Venue</dt><dd><span className="font-semibold">{event.venue.name}</span><br /><span className="text-white/75">{event.venue.address}</span></dd></div>
            </div>
          </dl>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {event.registration.isOpen ? (
              <Button asChild variant="gold" size="lg" className="text-base">
                <Link to="/register" data-testid="hero-register">REGISTER NOW <ArrowRight /></Link>
              </Button>
            ) : (
              <p className="rounded-md bg-white/10 px-4 py-3 text-sm" role="status">{event.registration.message}</p>
            )}
            <Button asChild variant="outline" size="lg" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <a href="#agenda">View Programme</a>
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-white/5 p-5 sm:p-6">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-white/80">Countdown to commencement</p>
          {event.countdown.enabled ? <Countdown target={event.countdown.target} endsAt={event.endsAt} /> : <p className="text-white/80">{formatDate(event.startsAt)}</p>}
          <p className="mt-4 text-xs text-white/70">All times are West Africa Time (WAT, Africa/Lagos).</p>
        </div>
      </div>
    </section>
  );
}

// ───────────── About + Background ─────────────
export function About({ event }: { event: PublicEvent }) {
  const c = event.content;
  const bg = c.background;
  return (
    <>
      <section id="about" className="py-14 sm:py-20">
        <div className="container grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <SectionHeader kicker="About" title={c.about.heading} />
          <div className="space-y-4 text-base leading-relaxed text-muted-foreground">
            {c.about.body.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <Card className="flex items-center gap-3 p-4"><Logo which="bit" size={44} /><span className="text-sm font-medium text-foreground">Ogun State Bureau of Information Technology</span></Card>
              <Card className="flex items-center gap-3 p-4"><Logo which="ncc" size={44} /><span className="text-sm font-medium text-foreground">Nigerian Communications Commission</span></Card>
            </div>
          </div>
        </div>
      </section>

      <section id="background" className="border-y bg-muted/40 py-14 sm:py-20">
        <div className="container">
          <SectionHeader kicker="Context" title={bg.heading} intro={bg.intro} />
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="p-6">
              <Gavel className="mb-3 h-8 w-8 text-primary" aria-hidden />
              <h3 className="mb-2 text-lg font-semibold">{bg.presidentialDirective.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{bg.presidentialDirective.body}</p>
            </Card>
            <Card className="p-6">
              <Landmark className="mb-3 h-8 w-8 text-primary" aria-hidden />
              <h3 className="mb-2 text-lg font-semibold">{bg.policyAlignment.title}</h3>
              <p className="mb-3 text-sm leading-relaxed text-muted-foreground">{bg.policyAlignment.body}</p>
              <ul className="space-y-3">
                {bg.policyAlignment.pillars.map((p) => (
                  <li key={p.name} className="rounded-md border-l-4 border-gold bg-background p-3">
                    <p className="text-sm font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.description}</p>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-6">
              <ScrollText className="mb-3 h-8 w-8 text-primary" aria-hidden />
              <h3 className="mb-2 text-lg font-semibold">{bg.coreMandate.title}</h3>
              {bg.coreMandate.intro && <p className="mb-3 text-sm text-muted-foreground">{bg.coreMandate.intro}</p>}
              <ol className="space-y-2">
                {bg.coreMandate.points.map((pt, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                    <span className="text-muted-foreground">{pt}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </section>
    </>
  );
}

// ───────────── Objectives & Stakeholders ─────────────
export function Objectives({ event }: { event: PublicEvent }) {
  return (
    <section id="objectives" className="py-14 sm:py-20">
      <div className="container">
        <SectionHeader kicker="Objectives" title="What the meeting will achieve" center />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {event.content.objectives.map((o) => (
            <Card key={o.title} className="group p-6 transition-shadow hover:shadow-md">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <DynamicIcon name={o.icon} className="h-6 w-6" />
              </div>
              <h3 className="mb-2 font-semibold">{o.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{o.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Stakeholders({ event }: { event: PublicEvent }) {
  return (
    <section id="stakeholders" className="border-y bg-muted/40 py-14 sm:py-20">
      <div className="container">
        <SectionHeader kicker="Who will attend" title="Expected stakeholders" intro="The engagement convenes the institutions that own, operate, protect and depend on critical information infrastructure in Ogun State." center />
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {event.content.stakeholders.map((s) => (
            <li key={s.title} className="flex items-center gap-3 rounded-lg border bg-card p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[hsl(40_80%_30%)] dark:text-gold">
                <DynamicIcon name={s.icon} className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium">{s.title}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ───────────── Agenda ─────────────
const KIND_META: Record<AgendaKind, { label: string; icon: typeof Mic; cls: string }> = {
  SESSION: { label: 'Session', icon: Users, cls: 'bg-primary/10 text-primary' },
  KEYNOTE: { label: 'Keynote', icon: Mic, cls: 'bg-gold/20 text-[hsl(40_80%_28%)] dark:text-gold' },
  CEREMONY: { label: 'Ceremony', icon: Landmark, cls: 'bg-secondary text-secondary-foreground' },
  BREAK: { label: 'Break', icon: Coffee, cls: 'bg-muted text-muted-foreground' },
  NETWORKING: { label: 'Arrival / Networking', icon: Users, cls: 'bg-muted text-muted-foreground' },
};

function lagosHHmm(d = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

export function Agenda({ event }: { event: PublicEvent }) {
  const [filter, setFilter] = useState<AgendaKind | 'ALL'>('ALL');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const isEventDay = lagosYmd(now) === lagosYmd(new Date(event.startsAt));
  const hhmm = lagosHHmm(now);
  const currentId = isEventDay ? event.agenda.find((a) => a.startTime <= hhmm && hhmm < a.endTime)?.id : undefined;
  const kinds = useMemo(() => Array.from(new Set(event.agenda.map((a) => a.kind))), [event.agenda]);
  const items = event.agenda.filter((a) => filter === 'ALL' || a.kind === filter);

  return (
    <section id="agenda" className="py-14 sm:py-20">
      <div className="container">
        <SectionHeader kicker="Programme" title="Event agenda" intro={`${formatDate(event.startsAt)} · ${event.venue.name}. All times WAT.`} />
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter programme">
          {(['ALL', ...kinds] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={cn('focus-ring rounded-full border px-3 py-1.5 text-sm font-medium transition-colors', filter === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}
            >
              {k === 'ALL' ? 'All sessions' : KIND_META[k].label}
            </button>
          ))}
        </div>
        <ol className="relative space-y-3 border-l-2 border-primary/20 pl-5 sm:pl-8" data-testid="agenda-list">
          {items.map((a: AgendaItem) => {
            const meta = KIND_META[a.kind];
            const Icon = meta.icon;
            const live = a.id === currentId;
            return (
              <li key={a.id} className="relative">
                <span className={cn('absolute -left-[1.84rem] top-5 h-3.5 w-3.5 rounded-full border-2 border-background sm:-left-[2.6rem]', live ? 'bg-gold ring-4 ring-gold/30' : 'bg-primary')} aria-hidden />
                <Card className={cn('flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-6', live && 'border-gold shadow-md')}>
                  <div className="shrink-0 sm:w-40">
                    <p className="font-mono text-sm font-bold text-primary">{formatHHmm(a.startTime)} – {formatHHmm(a.endTime)}</p>
                    {live && <Badge variant="gold" className="mt-1">Happening now</Badge>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold leading-snug">{a.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground"><span className="sr-only">Responsible: </span>{a.responsible}</p>
                    {a.description && <p className="mt-2 text-sm">{a.description}</p>}
                  </div>
                  <span className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 text-xs font-medium', meta.cls)}>
                    <Icon className="h-3.5 w-3.5" aria-hidden /> {meta.label}
                  </span>
                </Card>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

// ───────────── Venue ─────────────
export function Venue({ event }: { event: PublicEvent }) {
  return (
    <section id="venue" className="border-y bg-muted/40 py-14 sm:py-20">
      <div className="container grid gap-8 lg:grid-cols-2">
        <div>
          <SectionHeader kicker="Venue" title={event.venue.name} />
          <p className="flex items-start gap-2 text-base"><MapPin className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />{event.venue.address}</p>
          {event.venue.directions && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{event.venue.directions}</p>}
          {event.venue.mapUrl && (
            <Button asChild variant="outline" className="mt-6">
              <a href={event.venue.mapUrl} target="_blank" rel="noopener noreferrer"><Navigation /> Get directions <ExternalLink className="opacity-60" /></a>
            </Button>
          )}
        </div>
        <Card className="p-6">
          <h3 className="mb-4 flex items-center gap-2 font-semibold"><Clock className="h-5 w-5 text-primary" aria-hidden /> Schedule at a glance</h3>
          <dl className="divide-y">
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Date</dt><dd className="text-right font-medium">{formatDate(event.startsAt)}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Arrival & registration</dt><dd className="font-medium">{formatTime(event.arrivalAt)} – {formatTime(event.startsAt)}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Official commencement</dt><dd className="font-medium">{formatTime(event.startsAt)}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Closing & lunch</dt><dd className="font-medium">until {formatTime(event.endsAt)}</dd></div>
          </dl>
          <p className="mt-4 rounded-md bg-primary/10 p-3 text-sm text-primary"><Target className="mr-1 inline h-4 w-4" aria-hidden /> {event.participationNote} Please bring your digital badge (QR code) for fast check-in.</p>
        </Card>
      </div>
    </section>
  );
}

// ───────────── Materials ─────────────
export function MaterialList({ compact = false }: { compact?: boolean }) {
  const { data, isLoading, isError } = usePublicMaterials();
  if (isLoading) return <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-24" />)}</div>;
  if (isError) return <p className="text-sm text-destructive">Event materials could not be loaded.</p>;
  if (!data?.length) return <EmptyState title="No materials published yet" description="Brochures, presentations and reports will appear here when they are released." icon={<FileText className="h-8 w-8" />} />;
  return (
    <ul className={cn('grid gap-3', !compact && 'sm:grid-cols-2')} data-testid="materials-list">
      {data.map((m) => (
        <li key={m.id}>
          <Card className="flex items-start gap-4 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold uppercase text-primary">{m.extension}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-snug">{m.title}</p>
              {m.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{m.category.replace('_', ' ').toLowerCase()} · {formatBytes(m.sizeBytes)}</p>
            </div>
            <Button asChild variant="outline" size="icon" aria-label={`Download ${m.title}`}>
              <a href={materialDownloadUrl(m.id)} download><Download /></a>
            </Button>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function Materials() {
  return (
    <section id="materials" className="py-14 sm:py-20">
      <div className="container">
        <SectionHeader kicker="Resources" title="Event materials" intro="Download official documents for the meeting." />
        <MaterialList />
      </div>
    </section>
  );
}

export function RegisterCta({ event }: { event: PublicEvent }) {
  return (
    <section className="bg-primary py-12 text-primary-foreground">
      <div className="container flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold">Received an invitation?</h2>
          <p className="mt-1 opacity-90">Register in under two minutes and receive your digital badge with QR code for fast check-in.</p>
        </div>
        {event.registration.isOpen ? (
          <Button asChild variant="gold" size="lg"><Link to="/register">Register now <ArrowRight /></Link></Button>
        ) : (
          <p className="rounded-md bg-black/15 px-4 py-3 text-sm">{event.registration.message}</p>
        )}
      </div>
    </section>
  );
}
