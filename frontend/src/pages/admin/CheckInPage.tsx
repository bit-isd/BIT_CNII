import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Keyboard, Loader2, Search, ShieldAlert, Undo2, UserCheck, XCircle } from 'lucide-react';
import type QrScannerType from 'qr-scanner';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, CardContent, CardHeader, CardTitle, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/confirm';
import { Meter } from '@/features/analytics/charts';
import { P, useAuth } from '@/features/auth/auth';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, ApiError, errorMessage } from '@/lib/api';
import { cn, formatTime } from '@/lib/utils';
import type { CheckInSummary, Participant } from '@/types';

interface RecentResponse {
  stats: { checkedIn: number; total: number; pending: number };
  recent: { id: string; action: string; method: string; createdAt: string; performedBy: string | null; participant: { id: string; registrationNumber: string; fullName: string; organisationName: string } }[];
}

type Outcome =
  | { kind: 'preview'; p: CheckInSummary; method: 'QR' | 'MANUAL' }
  | { kind: 'success'; p: CheckInSummary; override: boolean }
  | { kind: 'already'; p: CheckInSummary; message: string; method: 'QR' | 'MANUAL' }
  | { kind: 'ineligible'; p: CheckInSummary; message: string; method: 'QR' | 'MANUAL' }
  | { kind: 'error'; message: string };

function Scanner({ onCode, paused }: { onCode: (code: string) => void; paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScannerType | null>(null);
  const [state, setState] = useState<'idle' | 'starting' | 'running' | 'denied' | 'unavailable'>('idle');
  const last = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  const start = useCallback(async () => {
    if (!video.current) return;
    setState('starting');
    try {
      const QrScanner = (await import('qr-scanner')).default;
      if (!(await QrScanner.hasCamera())) { setState('unavailable'); return; }
      scanner.current?.destroy();
      scanner.current = new QrScanner(video.current, (r) => {
        const now = Date.now();
        // Ignore the same code seen repeatedly within 4 seconds.
        if (r.data === last.current.code && now - last.current.at < 4000) return;
        last.current = { code: r.data, at: now };
        onCodeRef.current(r.data);
      }, { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 5, returnDetailedScanResult: true });
      await scanner.current.start();
      setState('running');
    } catch (e) {
      setState(String(e).toLowerCase().includes('permission') || (e as Error)?.name === 'NotAllowedError' ? 'denied' : 'unavailable');
    }
  }, []);

  const stop = useCallback(() => { scanner.current?.stop(); setState('idle'); }, []);
  useEffect(() => () => scanner.current?.destroy(), []);
  useEffect(() => { if (state === 'running') { if (paused) scanner.current?.pause(); else void scanner.current?.start(); } }, [paused, state]);

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-xl border bg-black">
        <video ref={video} className="h-full w-full object-cover" muted playsInline aria-label="Camera preview" />
        {state !== 'running' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/90">
            {state === 'starting' ? <Loader2 className="h-8 w-8 animate-spin" /> : <Camera className="h-10 w-10 opacity-70" />}
            {state === 'denied' && <p>Camera permission was denied. Allow camera access in your browser settings, or use manual entry.</p>}
            {state === 'unavailable' && <p>No camera is available on this device (a secure HTTPS connection is required). Use manual entry instead.</p>}
            {state === 'idle' && <p>Point the camera at the QR code on the participant's badge.</p>}
          </div>
        )}
      </div>
      <div className="flex justify-center">
        {state === 'running' ? <Button variant="outline" onClick={stop}><CameraOff /> Stop camera</Button> : <Button onClick={() => void start()} loading={state === 'starting'} data-testid="start-camera"><Camera /> Start camera</Button>}
      </div>
    </div>
  );
}

function ResultCard({ outcome, onCheckIn, onUndo, onDismiss, busy }: { outcome: Outcome; onCheckIn: (override: boolean) => void; onUndo: (id: string) => void; onDismiss: () => void; busy: boolean }) {
  const { can } = useAuth();
  const [note, setNote] = useState('');
  if (outcome.kind === 'error') {
    return (
      <div className="flex items-start gap-3 rounded-xl border-2 border-destructive/50 bg-destructive/10 p-4" role="alert" data-testid="checkin-result">
        <XCircle className="h-8 w-8 shrink-0 text-destructive" aria-hidden />
        <div className="flex-1"><p className="font-semibold">Not found</p><p className="text-sm">{outcome.message}</p></div>
        <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button>
      </div>
    );
  }
  const p = outcome.p;
  const tone = { preview: 'border-primary/40 bg-primary/5', success: 'border-success/60 bg-success/10', already: 'border-warning/60 bg-warning/10', ineligible: 'border-destructive/50 bg-destructive/10' }[outcome.kind];
  const Icon = { preview: UserCheck, success: CheckCircle2, already: AlertTriangle, ineligible: ShieldAlert }[outcome.kind];
  const iconTone = { preview: 'text-primary', success: 'text-success', already: 'text-warning', ineligible: 'text-destructive' }[outcome.kind];
  const heading = { preview: 'Confirm check-in', success: outcome.kind === 'success' && outcome.override ? 'Checked in (override)' : 'Checked in', already: 'Already checked in', ineligible: 'Cannot check in' }[outcome.kind];
  return (
    <div className={cn('rounded-xl border-2 p-4', tone)} role="status" aria-live="polite" data-testid="checkin-result" data-outcome={outcome.kind}>
      <div className="flex items-start gap-3">
        <Icon className={cn('h-9 w-9 shrink-0', iconTone)} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold uppercase tracking-wide">{heading}</p>
          <p className="mt-1 text-xl font-bold leading-tight">{p.fullName}</p>
          <p className="font-mono text-sm font-semibold">{p.registrationNumber}</p>
          <p className="mt-1 text-sm text-muted-foreground">{p.designation} · {p.organisationName}</p>
          <p className="text-xs text-muted-foreground">{p.sector} · {p.lga}</p>
          {(outcome.kind === 'already' || outcome.kind === 'ineligible') && <p className="mt-2 text-sm font-medium">{outcome.message}</p>}
          {p.status !== 'REGISTERED' && <Badge variant="destructive" className="mt-2">{p.status.toLowerCase()}</Badge>}
        </div>
      </div>
      {(outcome.kind === 'already' || outcome.kind === 'ineligible') && can(P.CHECKIN_OVERRIDE) && !p.archived && (
        <div className="mt-3 space-y-1">
          <Label htmlFor="override-note">Override reason (recorded in the audit log)</Label>
          <Textarea id="override-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {outcome.kind === 'preview' && <Button size="lg" onClick={() => onCheckIn(false)} loading={busy} data-testid="confirm-check-in"><UserCheck /> Check in</Button>}
        {(outcome.kind === 'already' || outcome.kind === 'ineligible') && can(P.CHECKIN_OVERRIDE) && !p.archived && (
          <Button variant="secondary" onClick={() => onCheckIn(true)} loading={busy} data-note={note} data-testid="override-check-in" id="override-btn">Override &amp; check in</Button>
        )}
        {outcome.kind === 'success' && can(P.CHECKIN_OVERRIDE) && <Button variant="outline" onClick={() => onUndo(p.id)} loading={busy}><Undo2 /> Undo</Button>}
        <Button variant="ghost" onClick={onDismiss}>{outcome.kind === 'success' ? 'Next participant' : 'Cancel'}</Button>
      </div>
    </div>
  );
}

export function CheckInPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [sp, setSp] = useSearchParams();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [autoConfirm, setAutoConfirm] = useState(false);
  const [nameQuery, setNameQuery] = useState('');
  const recent = useQuery({ queryKey: ['admin', 'checkins', 'recent'], queryFn: () => api<RecentResponse>('/admin/check-ins/recent'), refetchInterval: 15_000 });
  const search = useQuery({
    queryKey: ['admin', 'checkin-search', nameQuery],
    queryFn: () => api<Participant[]>('/admin/participants', { query: { q: nameQuery, pageSize: 10 } }),
    enabled: can(P.PARTICIPANTS_READ) && nameQuery.trim().length >= 2,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'checkins'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'participants'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
  };

  const doCheckIn = async (body: { participantId?: string; code?: string; method: 'QR' | 'MANUAL'; override?: boolean; note?: string }) => {
    setBusy(true);
    try {
      const r = await api<{ action: string; participant: CheckInSummary }>('/admin/check-ins', { method: 'POST', body });
      setOutcome({ kind: 'success', p: r.participant, override: r.action === 'OVERRIDE_CHECK_IN' });
      if ('vibrate' in navigator) navigator.vibrate?.(80);
      refresh();
    } catch (e) {
      const d = e instanceof ApiError ? (e.details as { participant?: CheckInSummary } | undefined) : undefined;
      if (e instanceof ApiError && d?.participant && e.code === 'ALREADY_CHECKED_IN') setOutcome({ kind: 'already', p: d.participant, message: e.message, method: body.method });
      else if (e instanceof ApiError && d?.participant) setOutcome({ kind: 'ineligible', p: d.participant, message: e.message, method: body.method });
      else setOutcome({ kind: 'error', message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const lookup = async (raw: string, method: 'QR' | 'MANUAL') => {
    const value = raw.trim();
    if (value.length < 3) return;
    if (autoConfirm && method === 'QR') return doCheckIn({ code: value, method });
    setBusy(true);
    try {
      const p = await api<CheckInSummary>('/admin/check-ins/lookup', { query: { code: value } });
      if (p.archived) setOutcome({ kind: 'ineligible', p, message: 'This registration has been archived.', method });
      else if (p.checkedIn) setOutcome({ kind: 'already', p, message: `Already checked in${p.checkedInAt ? ' at ' + formatTime(p.checkedInAt) : ''}${p.checkedInBy ? ' by ' + p.checkedInBy : ''}.`, method });
      else if (p.status !== 'REGISTERED') setOutcome({ kind: 'ineligible', p, message: `This registration is marked ${p.status.toLowerCase()}.`, method });
      else setOutcome({ kind: 'preview', p, method });
    } catch (e) {
      setOutcome({ kind: 'error', message: e instanceof ApiError && e.status === 404 ? 'No registration matches this code. Check the badge or search by name.' : errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  // Support deep links such as /admin/check-in?code=BITCNII26-000001 (e.g. scanning a badge with a phone camera app).
  useEffect(() => {
    const c = sp.get('code');
    if (c) { setCode(c); void lookup(c, 'MANUAL'); setSp({}, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onCheckIn = (override: boolean) => {
    if (!outcome || outcome.kind === 'error') return;
    const note = (document.getElementById('override-note') as HTMLTextAreaElement | null)?.value || undefined;
    void doCheckIn({ participantId: outcome.p.id, method: outcome.kind === 'success' ? 'MANUAL' : outcome.method, override, note });
  };
  const onUndo = async (id: string) => {
    if (!(await confirm({ title: 'Undo this check-in?', confirmLabel: 'Undo check-in' }))) return;
    setBusy(true);
    try {
      await api(`/admin/check-ins/${id}/undo`, { method: 'POST' });
      toast.success('Check-in undone');
      setOutcome(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const stats = recent.data?.stats;
  return (
    <div className="space-y-4">
      <PageHeader title="Event check-in" description="Scan the QR code on a participant's badge, or search manually." />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {outcome && <ResultCard outcome={outcome} onCheckIn={onCheckIn} onUndo={(id) => void onUndo(id)} onDismiss={() => { setOutcome(null); setCode(''); }} busy={busy} />}
          <Card>
            <Tabs defaultValue="manual" className="p-4">
              <TabsList>
                <TabsTrigger value="scan"><Camera className="mr-1.5 h-4 w-4" /> Scan QR</TabsTrigger>
                <TabsTrigger value="manual"><Keyboard className="mr-1.5 h-4 w-4" /> Manual</TabsTrigger>
              </TabsList>
              <TabsContent value="scan" className="space-y-3">
                <Scanner onCode={(c) => void lookup(c, 'QR')} paused={!!outcome && outcome.kind !== 'success'} />
                <label className="flex items-center justify-center gap-2 text-sm">
                  <input type="checkbox" checked={autoConfirm} onChange={(e) => setAutoConfirm(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                  Check in immediately on scan (fast lane)
                </label>
              </TabsContent>
              <TabsContent value="manual" className="space-y-5">
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void lookup(code, 'MANUAL'); }}>
                  <Label htmlFor="code">Registration number or badge code</Label>
                  <div className="flex gap-2">
                    <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BITCNII26-000123" className="font-mono uppercase" autoComplete="off" data-testid="checkin-code" />
                    <Button type="submit" loading={busy} data-testid="checkin-lookup"><Search /> Find</Button>
                  </div>
                </form>
                {can(P.PARTICIPANTS_READ) && (
                  <div className="space-y-2">
                    <Label htmlFor="name-search">Or search by name, phone or organisation</Label>
                    <Input id="name-search" value={nameQuery} onChange={(e) => setNameQuery(e.target.value)} placeholder="Start typing…" autoComplete="off" />
                    {search.data && nameQuery.trim().length >= 2 && (
                      <ul className="divide-y rounded-md border" aria-label="Search results">
                        {search.data.length === 0 && <li className="p-3 text-sm text-muted-foreground">No matches.</li>}
                        {search.data.map((r) => (
                          <li key={r.id}>
                            <button type="button" className="flex w-full items-center justify-between gap-2 p-3 text-left hover:bg-accent" onClick={() => void lookup(r.registrationNumber, 'MANUAL')}>
                              <span className="min-w-0"><span className="block truncate font-medium">{r.fullName}</span><span className="block truncate text-xs text-muted-foreground">{r.registrationNumber} · {r.organisationName}</span></span>
                              {r.checkedIn ? <Badge variant="gold">In</Badge> : <Badge variant="outline">Pending</Badge>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">{stats ? <Meter value={stats.checkedIn} total={stats.total} label="Checked in" /> : <p className="text-sm text-muted-foreground">Loading…</p>}</Card>
          <Card>
            <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
            <CardContent>
              {!recent.data?.recent.length ? <p className="text-sm text-muted-foreground">No check-ins yet.</p> : (
                <ol className="space-y-2 text-sm" aria-live="polite">
                  {recent.data.recent.map((r) => (
                    <li key={r.id} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0">
                      <div className="min-w-0">
                        {can(P.PARTICIPANTS_READ) ? <Link to={`/admin/participants/${r.participant.id}`} className="block truncate font-medium hover:underline">{r.participant.fullName}</Link> : <span className="block truncate font-medium">{r.participant.fullName}</span>}
                        <span className="block text-xs text-muted-foreground">{r.participant.registrationNumber} · {r.performedBy ?? '—'}</span>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        <span className="tabular-nums">{formatTime(r.createdAt)}</span>
                        {r.action !== 'CHECK_IN' && <Badge variant={r.action === 'UNDO' ? 'muted' : 'warning'} className="ml-1">{r.action === 'UNDO' ? 'undo' : 'override'}</Badge>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
