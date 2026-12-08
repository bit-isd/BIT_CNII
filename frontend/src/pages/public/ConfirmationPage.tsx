import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CalendarDays, CheckCircle2, Clock, Download, FileDown, Mail, MapPin, Phone, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge as Pill, Card, Skeleton } from '@/components/ui/primitives';
import { useConfirmation } from '@/features/public-queries';
import { Badge } from '@/features/registration/Badge';
import { materialDownloadUrl } from '@/features/public-queries';
import { formatBytes, formatDate, formatTime } from '@/lib/utils';

export function ConfirmationPage() {
  const { token } = useParams();
  const { data, isLoading, isError, error } = useConfirmation(token);
  const badgeRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);

  useEffect(() => {
    document.title = 'Registration confirmed | BIT–CNII 2026';
  }, []);

  const run = async (kind: 'png' | 'pdf') => {
    if (!badgeRef.current || !data) return;
    setBusy(kind);
    try {
      // Loaded on demand: keeps html-to-image/jsPDF out of the initial bundle.
      const { downloadBadgePdf, downloadBadgePng } = await import('@/features/registration/badge-export');
      if (kind === 'png') await downloadBadgePng(badgeRef.current, data.registrationNumber);
      else await downloadBadgePdf(badgeRef.current, data.registrationNumber);
      toast.success('Badge downloaded');
    } catch {
      toast.error('Could not generate the badge file. Try Print instead, or take a screenshot.');
    } finally {
      setBusy(null);
    }
  };

  if (isLoading) return <div className="container max-w-md space-y-4 py-10"><Skeleton className="h-8" /><Skeleton className="aspect-[105/148] w-full" /></div>;
  if (isError || !data) {
    const notFound = (error as { status?: number })?.status === 404;
    return (
      <div className="container max-w-lg py-20 text-center">
        <AlertCircle className="mx-auto mb-3 h-10 w-10 text-warning" aria-hidden />
        <h1 className="text-xl font-semibold">{notFound ? 'Registration not found' : 'Could not load your registration'}</h1>
        <p className="mt-2 text-muted-foreground">{notFound ? 'This link is invalid or the registration was removed.' : 'Please check your connection and try again.'}</p>
        <Button asChild className="mt-6"><Link to="/registration/find">Find my registration</Link></Button>
      </div>
    );
  }

  const cancelled = data.status !== 'REGISTERED';

  return (
    <div className="bg-muted/30 pb-16">
      <div className="container max-w-5xl py-6 sm:py-10">
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-success/30 bg-success/10 p-4 print:hidden" role="status">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success" aria-hidden />
          <div>
            <h1 className="text-lg font-bold sm:text-xl">{cancelled ? 'Registration record' : 'You are registered!'}</h1>
            <p className="text-sm">
              <span className="font-semibold">{[data.title, data.fullName].filter(Boolean).join(' ')}</span> · Registration number{' '}
              <span className="font-mono font-bold" data-testid="confirmation-regno">{data.registrationNumber}</span>
            </p>
            {cancelled && <Pill variant="destructive" className="mt-2">Status: {data.status.toLowerCase()}</Pill>}
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-start">
          <div className="space-y-4">
            <Badge ref={badgeRef} data={data} />
            <div className="mx-auto grid max-w-[380px] grid-cols-3 gap-2 print:hidden">
              <Button variant="default" onClick={() => run('png')} loading={busy === 'png'} disabled={!!busy} data-testid="download-png"><Download /> Image</Button>
              <Button variant="outline" onClick={() => run('pdf')} loading={busy === 'pdf'} disabled={!!busy} data-testid="download-pdf"><FileDown /> PDF</Button>
              <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
            </div>
            <p className="mx-auto max-w-[380px] text-center text-xs text-muted-foreground print:hidden">
              Save this page or the badge. Present the QR code at the registration desk for check-in.
            </p>
          </div>

          <div className="space-y-5 print:hidden">
            {data.confirmationMessage && (
              <Card className="p-5"><p className="whitespace-pre-line text-sm leading-relaxed">{data.confirmationMessage}</p></Card>
            )}
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">{data.event.title}</h2>
              <p className="mb-4 text-sm italic text-muted-foreground">“{data.event.theme}”</p>
              <ul className="space-y-3 text-sm">
                <li className="flex gap-3"><CalendarDays className="h-5 w-5 shrink-0 text-primary" aria-hidden />{formatDate(data.event.startsAt)}</li>
                <li className="flex gap-3"><Clock className="h-5 w-5 shrink-0 text-primary" aria-hidden />Arrival {formatTime(data.event.arrivalAt)} · Commencement {formatTime(data.event.startsAt)} · Ends {formatTime(data.event.endsAt)}</li>
                <li className="flex gap-3"><MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span>{data.event.venueName}, {data.event.venueAddress}{data.event.venueMapUrl && <> · <a className="font-medium text-primary underline" href={data.event.venueMapUrl} target="_blank" rel="noopener noreferrer">Directions</a></>}</span></li>
              </ul>
            </Card>

            {data.materials.length > 0 && (
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">Event materials</h2>
                <ul className="divide-y">
                  {data.materials.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0 text-sm"><span className="font-medium">{m.title}</span> <span className="text-xs uppercase text-muted-foreground">· {m.extension} · {formatBytes(m.sizeBytes)}</span></span>
                      <Button asChild variant="outline" size="sm"><a href={materialDownloadUrl(m.id)} download><Download /> Download</a></Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card className="p-5">
              <h2 className="mb-2 font-semibold">Need help?</h2>
              {data.event.contactEmail || data.event.contactPhone ? (
                <ul className="space-y-2 text-sm">
                  {data.event.contactName && <li>{data.event.contactName}</li>}
                  {data.event.contactEmail && <li className="flex gap-2"><Mail className="h-4 w-4 text-primary" aria-hidden /><a className="underline" href={`mailto:${data.event.contactEmail}`}>{data.event.contactEmail}</a></li>}
                  {data.event.contactPhone && <li className="flex gap-2"><Phone className="h-4 w-4 text-primary" aria-hidden /><a className="underline" href={`tel:${data.event.contactPhone.replace(/\s+/g, '')}`}>{data.event.contactPhone}</a></li>}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Contact the protocol team at the registration desk on arrival.</p>
              )}
            </Card>
            <Button asChild variant="ghost"><Link to="/">← Back to the event page</Link></Button>
          </div>
        </div>
      </div>
    </div>
  );
}
