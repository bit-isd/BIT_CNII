import { useEffect } from 'react';
import { useFieldArray, useForm, type UseFormRegister } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { DynamicIcon, ICON_NAMES } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, SwitchField, Textarea } from '@/components/ui/form-controls';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { P, useAuth } from '@/features/auth/auth';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, ApiError, errorMessage } from '@/lib/api';
import { fromLagosInput, toLagosInput } from '@/lib/utils';
import type { EventContent, RegistrationState } from '@/types';

interface EventCore {
  id: string; title: string; shortTitle: string; theme: string; description: string; organisers: string; hostStatement: string; participationNote: string;
  venueName: string; venueAddress: string; venueDirections: string | null; venueMapUrl: string | null;
  arrivalAt: string; startsAt: string; endsAt: string; countdownTarget: string | null; showCountdown: boolean;
  contactName: string | null; contactEmail: string | null; contactPhone: string | null; registrationPrefix: string; content: EventContent;
}
interface RegSettings {
  registrationEnabled: boolean; opensAt: string | null; closesAt: string | null; closedMessage: string; dedupeByEmail: boolean; dedupeByPhone: boolean;
  confirmationMessage: string; privacyNotice: string; privacyPolicy: string;
}
interface SettingsResponse { event: EventCore; registration: RegSettings; registrationState: RegistrationState }

const useSettings = () => useQuery({ queryKey: ['admin', 'event-settings'], queryFn: () => api<SettingsResponse>('/admin/event-settings') });

function useSave<T>(path: string, method: 'PATCH' | 'PUT', setError?: (k: never, e: { message: string }) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: T) => api(path, { method, body }),
    onSuccess: () => {
      toast.success('Saved');
      void qc.invalidateQueries({ queryKey: ['admin', 'event-settings'] });
      void qc.invalidateQueries({ queryKey: ['public'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields && setError) for (const [k, m] of Object.entries(e.fields)) setError(k as never, { message: m });
      toast.error(errorMessage(e));
    },
  });
}

const STATE_LABEL: Record<RegistrationState, string> = { OPEN: 'Open', NOT_YET_OPEN: 'Scheduled (not yet open)', CLOSED: 'Closed (past closing time)', DISABLED: 'Disabled' };

function DetailsTab({ ev, canEdit }: { ev: EventCore; canEdit: boolean }) {
  const toForm = (e: EventCore) => ({
    ...e, venueDirections: e.venueDirections ?? '', venueMapUrl: e.venueMapUrl ?? '', contactName: e.contactName ?? '', contactEmail: e.contactEmail ?? '', contactPhone: e.contactPhone ?? '',
    arrivalAt: toLagosInput(e.arrivalAt), startsAt: toLagosInput(e.startsAt), endsAt: toLagosInput(e.endsAt), countdownTarget: toLagosInput(e.countdownTarget),
  });
  const form = useForm({ defaultValues: toForm(ev) });
  useEffect(() => form.reset(toForm(ev)), [ev, form]);
  const save = useSave<Record<string, unknown>>('/admin/event-settings', 'PATCH', form.setError as never);
  const err = (k: string) => (form.formState.errors as Record<string, { message?: string }>)[k]?.message;
  const r = form.register;
  return (
    <form className="space-y-6" onSubmit={form.handleSubmit((v) => {
      const { id: _id, content: _c, registrationPrefix: _p, ...rest } = v;
      save.mutate({ ...rest, arrivalAt: fromLagosInput(v.arrivalAt), startsAt: fromLagosInput(v.startsAt), endsAt: fromLagosInput(v.endsAt), countdownTarget: v.countdownTarget ? fromLagosInput(v.countdownTarget) : null });
    })}>
      <fieldset disabled={!canEdit} className="space-y-6">
        <Card><CardHeader><CardTitle>Event identity</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Full title" htmlFor="title" required className="sm:col-span-2" error={err('title')}><Input id="title" {...r('title', { required: true })} /></Field>
          <Field label="Short title" htmlFor="shortTitle" required error={err('shortTitle')}><Input id="shortTitle" {...r('shortTitle')} /></Field>
          <Field label="Theme" htmlFor="theme" required error={err('theme')}><Input id="theme" {...r('theme')} /></Field>
          <Field label="Description" htmlFor="description" required className="sm:col-span-2" error={err('description')}><Textarea id="description" rows={4} {...r('description')} /></Field>
          <Field label="Organisers" htmlFor="organisers" required error={err('organisers')}><Input id="organisers" {...r('organisers')} /></Field>
          <Field label="Host statement (shown on badges)" htmlFor="hostStatement" required error={err('hostStatement')}><Input id="hostStatement" {...r('hostStatement')} /></Field>
          <Field label="Participation note" htmlFor="participationNote" required className="sm:col-span-2" error={err('participationNote')}><Input id="participationNote" {...r('participationNote')} /></Field>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Date & time</CardTitle><CardDescription>All times are West Africa Time (Africa/Lagos).</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Arrival / registration desk opens" htmlFor="arrivalAt" required error={err('arrivalAt')}><Input id="arrivalAt" type="datetime-local" {...r('arrivalAt')} /></Field>
          <Field label="Event starts" htmlFor="startsAt" required error={err('startsAt')}><Input id="startsAt" type="datetime-local" {...r('startsAt')} /></Field>
          <Field label="Event ends" htmlFor="endsAt" required error={err('endsAt')}><Input id="endsAt" type="datetime-local" {...r('endsAt')} /></Field>
          <Field label="Countdown target" htmlFor="countdownTarget" hint="Leave empty to count down to the start time." error={err('countdownTarget')}><Input id="countdownTarget" type="datetime-local" {...r('countdownTarget')} /></Field>
          <div className="sm:col-span-2"><SwitchField label="Show countdown on the website" checked={form.watch('showCountdown')} onCheckedChange={(v) => form.setValue('showCountdown', v, { shouldDirty: true })} disabled={!canEdit} /></div>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Venue</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Venue name" htmlFor="venueName" required error={err('venueName')}><Input id="venueName" {...r('venueName')} /></Field>
          <Field label="Address" htmlFor="venueAddress" required error={err('venueAddress')}><Input id="venueAddress" {...r('venueAddress')} /></Field>
          <Field label="Directions" htmlFor="venueDirections" className="sm:col-span-2" error={err('venueDirections')}><Textarea id="venueDirections" rows={3} {...r('venueDirections')} /></Field>
          <Field label="Map link" htmlFor="venueMapUrl" hint="e.g. a Google Maps share link" className="sm:col-span-2" error={err('venueMapUrl')}><Input id="venueMapUrl" type="url" {...r('venueMapUrl')} /></Field>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Public contact</CardTitle><CardDescription>Only shown on the website when filled in. Use official contact details only.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-3">
          <Field label="Contact name / desk" htmlFor="contactName" error={err('contactName')}><Input id="contactName" {...r('contactName')} /></Field>
          <Field label="Email" htmlFor="contactEmail" error={err('contactEmail')}><Input id="contactEmail" type="email" {...r('contactEmail')} /></Field>
          <Field label="Phone" htmlFor="contactPhone" error={err('contactPhone')}><Input id="contactPhone" type="tel" {...r('contactPhone')} /></Field>
        </CardContent></Card>
      </fieldset>
      {canEdit && <div className="sticky bottom-4 flex justify-end"><Button type="submit" loading={save.isPending} className="shadow-lg"><Save /> Save event details</Button></div>}
    </form>
  );
}

function RegistrationTab({ reg, state, canEdit }: { reg: RegSettings; state: RegistrationState; canEdit: boolean }) {
  const toForm = (s: RegSettings) => ({ ...s, opensAt: toLagosInput(s.opensAt), closesAt: toLagosInput(s.closesAt) });
  const form = useForm({ defaultValues: toForm(reg) });
  useEffect(() => form.reset(toForm(reg)), [reg, form]);
  const save = useSave<Record<string, unknown>>('/admin/event-settings/registration', 'PATCH', form.setError as never);
  const err = (k: string) => (form.formState.errors as Record<string, { message?: string }>)[k]?.message;
  const w = form.watch;
  const sv = (k: 'registrationEnabled' | 'dedupeByEmail' | 'dedupeByPhone') => (v: boolean) => form.setValue(k, v, { shouldDirty: true });
  return (
    <form className="space-y-6" onSubmit={form.handleSubmit((v) => save.mutate({ ...v, opensAt: v.opensAt ? fromLagosInput(v.opensAt) : null, closesAt: v.closesAt ? fromLagosInput(v.closesAt) : null }))}>
      <fieldset disabled={!canEdit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2">Public registration <Badge variant={state === 'OPEN' ? 'success' : 'warning'} data-testid="registration-state">{STATE_LABEL[state]}</Badge></CardTitle>
            <CardDescription>Administrators can still register participants manually while public registration is closed.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <SwitchField label="Accept public registrations" description="Master switch. When off, the public form shows the closed message." checked={w('registrationEnabled')} onCheckedChange={sv('registrationEnabled')} disabled={!canEdit} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Opens at (optional)" htmlFor="opensAt" error={err('opensAt')}><Input id="opensAt" type="datetime-local" {...form.register('opensAt')} /></Field>
              <Field label="Closes at (optional)" htmlFor="closesAt" error={err('closesAt')}><Input id="closesAt" type="datetime-local" {...form.register('closesAt')} /></Field>
            </div>
            <Field label="Message shown when registration is closed" htmlFor="closedMessage" required error={err('closedMessage')}><Textarea id="closedMessage" rows={2} {...form.register('closedMessage')} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Duplicate prevention</CardTitle><CardDescription>Applies to new registrations. Enforced by the database, so it is safe under heavy traffic.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <SwitchField label="One registration per email address" checked={w('dedupeByEmail')} onCheckedChange={sv('dedupeByEmail')} disabled={!canEdit} />
            <SwitchField label="One registration per phone number" checked={w('dedupeByPhone')} onCheckedChange={sv('dedupeByPhone')} disabled={!canEdit} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Messages & privacy</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Field label="Confirmation message" htmlFor="confirmationMessage" required hint="Shown on the confirmation page after registration." error={err('confirmationMessage')}><Textarea id="confirmationMessage" rows={3} {...form.register('confirmationMessage')} /></Field>
            <Field label="Privacy notice (on the form)" htmlFor="privacyNotice" required error={err('privacyNotice')}><Textarea id="privacyNotice" rows={3} {...form.register('privacyNotice')} /></Field>
            <Field label="Full privacy policy (/privacy page)" htmlFor="privacyPolicy" required hint="Plain text; blank lines separate paragraphs. Must be reviewed by the data protection officer." error={err('privacyPolicy')}><Textarea id="privacyPolicy" rows={10} {...form.register('privacyPolicy')} /></Field>
          </CardContent>
        </Card>
      </fieldset>
      {canEdit && <div className="sticky bottom-4 flex justify-end"><Button type="submit" loading={save.isPending} className="shadow-lg" data-testid="save-registration-settings"><Save /> Save registration settings</Button></div>}
    </form>
  );
}

function IconSelect({ name, register }: { name: string; register: UseFormRegister<EventContent> }) {
  return (
    <NativeSelect className="w-40" {...register(name as never)} aria-label="Icon">
      {ICON_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
    </NativeSelect>
  );
}

function ContentTab({ content }: { content: EventContent }) {
  const form = useForm<EventContent>({ defaultValues: content });
  useEffect(() => form.reset(content), [content, form]);
  const save = useSave<EventContent>('/admin/event-settings/content', 'PUT');
  const { register: r, control, watch } = form;
  const objectives = useFieldArray({ control, name: 'objectives' });
  const stakeholders = useFieldArray({ control, name: 'stakeholders' });
  const pillars = useFieldArray({ control, name: 'background.policyAlignment.pillars' });
  const points = useFieldArray({ control, name: 'background.coreMandate.points' as never });
  return (
    <form className="space-y-6" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Card><CardHeader><CardTitle>About</CardTitle></CardHeader><CardContent className="space-y-3">
        <Field label="Heading" htmlFor="about.heading"><Input id="about.heading" {...r('about.heading')} /></Field>
        <Field label="Body" htmlFor="about.body"><Textarea id="about.body" rows={5} {...r('about.body')} /></Field>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Background & legal framework</CardTitle><CardDescription>Ensure wording matches official, approved documents.</CardDescription></CardHeader><CardContent className="space-y-4">
        <Field label="Section heading" htmlFor="bg.heading"><Input id="bg.heading" {...r('background.heading')} /></Field>
        <Field label="Introduction" htmlFor="bg.intro"><Textarea id="bg.intro" rows={4} {...r('background.intro')} /></Field>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <Field label="Directive title" htmlFor="pd.title"><Input id="pd.title" {...r('background.presidentialDirective.title')} /></Field>
          <Field label="Directive text" htmlFor="pd.body"><Textarea id="pd.body" rows={3} {...r('background.presidentialDirective.body')} /></Field>
          <Field label="Policy alignment title" htmlFor="pa.title"><Input id="pa.title" {...r('background.policyAlignment.title')} /></Field>
          <Field label="Policy alignment text" htmlFor="pa.body"><Textarea id="pa.body" rows={3} {...r('background.policyAlignment.body')} /></Field>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Policy pillars</p>
          {pillars.fields.map((f, i) => (
            <div key={f.id} className="flex gap-2">
              <Input className="w-56" aria-label="Pillar name" {...r(`background.policyAlignment.pillars.${i}.name`)} />
              <Input className="flex-1" aria-label="Pillar description" {...r(`background.policyAlignment.pillars.${i}.description`)} />
              <Button type="button" size="icon" variant="ghost" onClick={() => pillars.remove(i)} aria-label="Remove pillar"><Trash2 /></Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => pillars.append({ name: '', description: '' })}><Plus /> Add pillar</Button>
        </div>
        <Field label="Core mandate title" htmlFor="cm.title"><Input id="cm.title" {...r('background.coreMandate.title')} /></Field>
        <Field label="Core mandate introduction" htmlFor="cm.intro"><Textarea id="cm.intro" rows={2} {...r('background.coreMandate.intro')} /></Field>
        <div className="space-y-2">
          <p className="text-sm font-medium">Mandate points</p>
          {points.fields.map((f, i) => (
            <div key={f.id} className="flex gap-2">
              <Textarea rows={2} className="flex-1" aria-label={`Mandate point ${i + 1}`} {...r(`background.coreMandate.points.${i}` as const)} />
              <Button type="button" size="icon" variant="ghost" onClick={() => points.remove(i)} aria-label="Remove point"><Trash2 /></Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => points.append('' as never)}><Plus /> Add point</Button>
        </div>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Objectives</CardTitle></CardHeader><CardContent className="space-y-3">
        {objectives.fields.map((f, i) => (
          <div key={f.id} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[auto_1fr_auto]">
            <div className="flex items-center gap-2"><DynamicIcon name={watch(`objectives.${i}.icon`)} className="h-5 w-5 text-primary" /><IconSelect name={`objectives.${i}.icon`} register={r} /></div>
            <div className="space-y-2"><Input aria-label="Objective title" {...r(`objectives.${i}.title`)} /><Textarea rows={2} aria-label="Objective description" {...r(`objectives.${i}.description`)} /></div>
            <Button type="button" size="icon" variant="ghost" onClick={() => objectives.remove(i)} aria-label="Remove objective"><Trash2 /></Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => objectives.append({ icon: 'Target', title: '', description: '' })}><Plus /> Add objective</Button>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Stakeholder groups</CardTitle></CardHeader><CardContent className="space-y-2">
        {stakeholders.fields.map((f, i) => (
          <div key={f.id} className="flex items-center gap-2">
            <DynamicIcon name={watch(`stakeholders.${i}.icon`)} className="h-5 w-5 shrink-0 text-primary" />
            <IconSelect name={`stakeholders.${i}.icon`} register={r} />
            <Input className="flex-1" aria-label="Stakeholder group" {...r(`stakeholders.${i}.title`)} />
            <Button type="button" size="icon" variant="ghost" onClick={() => stakeholders.remove(i)} aria-label="Remove stakeholder group"><Trash2 /></Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => stakeholders.append({ icon: 'Building2', title: '' })}><Plus /> Add group</Button>
      </CardContent></Card>

      <div className="sticky bottom-4 flex justify-end"><Button type="submit" loading={save.isPending} className="shadow-lg"><Save /> Publish content</Button></div>
    </form>
  );
}

export function EventSettingsPage() {
  const { can } = useAuth();
  const q = useSettings();
  const d = q.data;
  const canEvent = can(P.EVENT_MANAGE);
  return (
    <div>
      <PageHeader title="Event settings" description="Changes are published to the public website immediately and recorded in the audit log." />
      {!d ? (q.error ? <p className="text-destructive">{errorMessage(q.error)}</p> : <Skeleton className="h-96" />) : (
        <Tabs defaultValue={canEvent ? 'details' : 'content'}>
          <TabsList>
            <TabsTrigger value="details">Event details</TabsTrigger>
            <TabsTrigger value="registration">Registration</TabsTrigger>
            {can(P.CONTENT_MANAGE) && <TabsTrigger value="content">Website content</TabsTrigger>}
          </TabsList>
          <TabsContent value="details"><DetailsTab ev={d.event} canEdit={canEvent} /></TabsContent>
          <TabsContent value="registration"><RegistrationTab reg={d.registration} state={d.registrationState} canEdit={canEvent} /></TabsContent>
          {can(P.CONTENT_MANAGE) && <TabsContent value="content"><ContentTab content={d.event.content} /></TabsContent>}
        </Tabs>
      )}
    </div>
  );
}
