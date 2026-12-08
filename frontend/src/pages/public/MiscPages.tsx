import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { BadgeCheck, CircleSlash, Search, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, fieldA11y, Input } from '@/components/ui/form-controls';
import { Card, Skeleton } from '@/components/ui/primitives';
import { usePrivacyPolicy, useVerification } from '@/features/public-queries';
import { looksLikePhone } from '@/features/registration/schema';
import { api, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function VerifyPage() {
  const { token } = useParams();
  const { data, isLoading } = useVerification(token);
  useEffect(() => {
    document.title = 'Verify registration | BIT–CNII 2026';
  }, []);
  if (isLoading) return <div className="container max-w-md py-16"><Skeleton className="h-48" /></div>;
  const valid = data?.valid;
  return (
    <div className="container max-w-md py-12">
      <Card className="overflow-hidden" data-testid="verify-result">
        <div className={valid ? 'bg-success p-6 text-success-foreground' : 'bg-destructive p-6 text-destructive-foreground'}>
          {valid ? <BadgeCheck className="mb-2 h-10 w-10" aria-hidden /> : <CircleSlash className="mb-2 h-10 w-10" aria-hidden />}
          <h1 className="text-xl font-bold">{valid ? 'Valid registration' : data?.status === 'NOT_FOUND' || !data ? 'Registration not found' : `Registration ${data.status.toLowerCase()}`}</h1>
        </div>
        {data?.registrationNumber && (
          <dl className="space-y-3 p-6 text-sm">
            <div><dt className="text-muted-foreground">Name</dt><dd className="text-lg font-semibold">{data.name}</dd></div>
            <div><dt className="text-muted-foreground">Registration number</dt><dd className="font-mono text-lg font-bold">{data.registrationNumber}</dd></div>
            <div><dt className="text-muted-foreground">Event</dt><dd>{data.event} · {formatDate(data.eventDate)}</dd></div>
            <div><dt className="text-muted-foreground">Check-in</dt><dd>{data.checkedIn ? 'Checked in' : 'Not yet checked in'}</dd></div>
          </dl>
        )}
        <div className="border-t p-4 text-center text-sm">
          <Link className="font-medium text-primary hover:underline" to={`/admin/check-in?code=${encodeURIComponent(token ?? '')}`}>Event staff: open check-in</Link>
        </div>
      </Card>
    </div>
  );
}

const findSchema = z.object({
  registrationNumber: z.string().trim().regex(/^[A-Za-z0-9]{2,20}-\d{6}$/, 'Enter your registration number, e.g. BITCNII26-000123'),
  phone: z.string().trim().refine(looksLikePhone, 'Enter the phone number you registered with'),
});

export function FindRegistrationPage() {
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof findSchema>>({ resolver: zodResolver(findSchema), defaultValues: { registrationNumber: '', phone: '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof findSchema>) => api<{ token: string }>('/public/registration/lookup', { method: 'POST', body: v }),
    onSuccess: (r) => navigate(`/registration/confirmation/${encodeURIComponent(r.token)}`),
  });
  const err = form.formState.errors;
  return (
    <div className="container max-w-md py-12">
      <Search className="mb-3 h-8 w-8 text-primary" aria-hidden />
      <h1 className="text-2xl font-bold">Find my registration</h1>
      <p className="mt-2 text-sm text-muted-foreground">Enter your registration number and the phone number you registered with to view or download your badge again.</p>
      <Card className="mt-6 p-5">
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          {m.error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{m.error instanceof ApiError && m.error.status === 404 ? 'No registration matches those details.' : (m.error as Error).message}</p>}
          <Field label="Registration number" htmlFor="registrationNumber" required error={err.registrationNumber?.message}>
            <Input {...form.register('registrationNumber')} {...fieldA11y('registrationNumber', err.registrationNumber?.message)} placeholder="BITCNII26-000123" autoCapitalize="characters" />
          </Field>
          <Field label="Phone number" htmlFor="phone" required error={err.phone?.message}>
            <Input {...form.register('phone')} {...fieldA11y('phone', err.phone?.message)} type="tel" inputMode="tel" placeholder="0803 123 4567" />
          </Field>
          <Button type="submit" className="w-full" loading={m.isPending}>Find registration</Button>
        </form>
      </Card>
      <p className="mt-4 text-sm">Not registered yet? <Link className="font-medium text-primary underline" to="/register">Register now</Link></p>
    </div>
  );
}

export function PrivacyPage() {
  const { data, isLoading } = usePrivacyPolicy();
  useEffect(() => {
    document.title = 'Privacy policy | BIT–CNII 2026';
  }, []);
  return (
    <div className="container max-w-3xl py-12">
      <ShieldAlert className="mb-3 h-8 w-8 text-primary" aria-hidden />
      <h1 className="text-2xl font-bold">Privacy policy</h1>
      {isLoading ? <Skeleton className="mt-6 h-64" /> : (
        <Card className="mt-6 p-6">
          <div className="whitespace-pre-line text-sm leading-relaxed">{data?.policy}</div>
          {(data?.contact.email || data?.contact.phone) && (
            <p className="mt-6 border-t pt-4 text-sm">Contact: {[data.contact.name, data.contact.email, data.contact.phone].filter(Boolean).join(' · ')}</p>
          )}
        </Card>
      )}
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="container max-w-md py-24 text-center">
      <p className="text-6xl font-black text-primary">404</p>
      <h1 className="mt-2 text-xl font-semibold">Page not found</h1>
      <Button asChild className="mt-6"><Link to="/">Go to the event page</Link></Button>
    </div>
  );
}
