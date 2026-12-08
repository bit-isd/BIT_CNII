import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox, Label } from '@/components/ui/form-controls';
import { Card, Skeleton } from '@/components/ui/primitives';
import { useFormOptions, usePublicEvent } from '@/features/public-queries';
import { RegistrationFields } from '@/features/registration/RegistrationFields';
import { registrationSchema, REQUIRED_FIELDS, toPayload, type RegistrationForm } from '@/features/registration/schema';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/utils';

interface RegisterResult {
  registrationNumber: string;
  token: string;
  fullName: string;
  replayed: boolean;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const event = usePublicEvent();
  const options = useFormOptions();
  const errorRef = useRef<HTMLDivElement>(null);

  const form = useForm<RegistrationForm>({
    resolver: zodResolver(registrationSchema),
    mode: 'onTouched',
    defaultValues: { titleId: '', firstName: '', middleName: '', lastName: '', designation: '', email: '', phone: '', sectorId: '', lgaId: '', organisationId: '', organisationName: '', privacyAccepted: false, website: '' },
  });
  const { register, control, handleSubmit, watch, setValue, setError, formState } = form;

  const mutation = useMutation({
    mutationFn: (v: RegistrationForm) => api<RegisterResult>('/public/registration', { method: 'POST', body: toPayload(v) }),
    onSuccess: (r) => {
      toast.success(r.replayed ? 'You are already registered.' : 'Registration successful!');
      navigate(`/registration/confirmation/${encodeURIComponent(r.token)}`, { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) {
        for (const [k, msg] of Object.entries(e.fields)) setError(k as keyof RegistrationForm, { type: 'server', message: msg }, { shouldFocus: true });
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    },
  });

  useEffect(() => {
    document.title = 'Register | BIT–CNII 2026';
  }, []);

  const values = watch();
  const done = REQUIRED_FIELDS.filter((k) => !!values[k]).length + (values.organisationId || (values.organisationName?.length ?? 0) > 1 ? 1 : 0);
  const total = REQUIRED_FIELDS.length + 1;
  const pct = Math.round((done / total) * 100);

  if (event.isLoading || options.isLoading) {
    return <div className="container max-w-3xl space-y-4 py-10"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-96 w-full" /></div>;
  }
  if (event.isError || options.isError || !event.data || !options.data) {
    return (
      <div className="container max-w-xl py-20 text-center">
        <AlertCircle className="mx-auto mb-3 h-10 w-10 text-warning" aria-hidden />
        <h1 className="text-xl font-semibold">The registration form could not be loaded</h1>
        <p className="mt-2 text-muted-foreground">Check your internet connection and try again.</p>
        <Button className="mt-6" onClick={() => { event.refetch(); options.refetch(); }}>Retry</Button>
      </div>
    );
  }

  const ev = event.data;
  if (!ev.registration.isOpen) {
    return (
      <div className="container max-w-xl py-20 text-center" data-testid="registration-closed">
        <Lock className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden />
        <h1 className="text-xl font-semibold">Registration is not open</h1>
        <p className="mt-2 text-muted-foreground">{ev.registration.message}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild variant="outline"><Link to="/">Back to event page</Link></Button>
          <Button asChild variant="ghost"><Link to="/registration/find">Find my registration</Link></Button>
        </div>
      </div>
    );
  }

  const serverError = mutation.error instanceof ApiError ? mutation.error : mutation.error ? new ApiError(0, 'ERROR', 'Something went wrong. Please try again.') : null;

  return (
    <div className="bg-muted/30 pb-16">
      <div className="bg-ogun-green-dark py-8 text-white">
        <div className="container max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ogun-gold">{ev.shortTitle} · Participant registration</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Register for the meeting</h1>
          <p className="mt-2 text-sm text-white/80">{formatDate(ev.startsAt)} · {formatTime(ev.startsAt)} · {ev.venue.name}</p>
          <p className="mt-1 text-sm text-white/80">{ev.participationNote}</p>
        </div>
      </div>

      {/* Progress indicator */}
      <div className="sticky top-16 z-30 border-b bg-background/95 backdrop-blur">
        <div className="container max-w-3xl py-2.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>{pct === 100 ? 'Ready to submit' : 'Complete the required fields'}</span>
            <span className="tabular-nums text-muted-foreground">{done}/{total}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Form completion">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="container max-w-3xl pt-6">
        <form onSubmit={handleSubmit((v) => { if (!mutation.isPending) mutation.mutate(v); })} noValidate className="space-y-6" aria-label="Registration form">
          {serverError && (
            <div ref={errorRef} tabIndex={-1} role="alert" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm outline-none">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
              <div>
                <p className="font-semibold text-destructive">{serverError.code === 'DUPLICATE_REGISTRATION' ? 'You may already be registered' : 'Registration could not be completed'}</p>
                <p className="mt-1">{serverError.message}</p>
                {serverError.code === 'DUPLICATE_REGISTRATION' && (
                  <Link to="/registration/find" className="mt-2 inline-block font-semibold text-primary underline">Find my registration</Link>
                )}
              </div>
            </div>
          )}

          <Card className="space-y-8 p-5 sm:p-7">
            <RegistrationFields options={options.data} register={register} control={control} errors={formState.errors} watch={watch} setValue={setValue} />
          </Card>

          <Card className="space-y-4 p-5 sm:p-7">
            <h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="h-5 w-5 text-primary" aria-hidden /> Privacy notice</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{ev.registration.privacyNotice}</p>
            <p className="text-sm"><Link to="/privacy" target="_blank" className="font-medium text-primary underline">Read the full privacy policy</Link></p>
            <div className="flex items-start gap-3 rounded-md bg-muted/60 p-3">
              <Checkbox
                id="privacyAccepted"
                checked={values.privacyAccepted}
                onCheckedChange={(c) => setValue('privacyAccepted', c === true, { shouldValidate: true, shouldTouch: true })}
                aria-invalid={!!formState.errors.privacyAccepted || undefined}
                aria-describedby={formState.errors.privacyAccepted ? 'privacyAccepted-error' : undefined}
                className="mt-0.5"
              />
              <Label htmlFor="privacyAccepted" className="text-sm font-normal leading-snug">
                I have read the privacy notice and agree to my information being used to manage my participation in this event. <span className="text-destructive" aria-hidden>*</span>
              </Label>
            </div>
            {formState.errors.privacyAccepted && <p id="privacyAccepted-error" role="alert" className="text-sm font-medium text-destructive">{formState.errors.privacyAccepted.message}</p>}
            {/* Honeypot — hidden from people, tempting for bots */}
            <div className="absolute -left-[9999px]" aria-hidden>
              <label htmlFor="website">Website</label>
              <input id="website" tabIndex={-1} autoComplete="off" {...register('website')} />
            </div>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Link to="/registration/find" className="text-sm font-medium text-primary hover:underline">Already registered? Find your badge</Link>
            <Button type="submit" size="lg" className="w-full sm:w-auto" loading={mutation.isPending} data-testid="submit-registration">
              {mutation.isPending ? 'Submitting…' : 'Submit registration'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
