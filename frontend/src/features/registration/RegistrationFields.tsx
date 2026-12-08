import { useState } from 'react';
import { Controller, type Control, type FieldErrors, type UseFormRegister, type UseFormSetValue, type UseFormWatch } from 'react-hook-form';
import { Building2, UserRound } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { Field, fieldA11y, Input, NativeSelect } from '@/components/ui/form-controls';
import type { FormOptions } from '@/types';
import type { RegistrationForm } from './schema';

interface Props {
  options: FormOptions;
  register: UseFormRegister<RegistrationForm>;
  control: Control<RegistrationForm>;
  errors: FieldErrors<RegistrationForm>;
  watch: UseFormWatch<RegistrationForm>;
  setValue: UseFormSetValue<RegistrationForm>;
  /** Admin forms may show contact fields read-only. */
  contactReadOnly?: boolean;
}

/** Participant fields shared by the public registration form and the admin manual-registration form. */
export function RegistrationFields({ options, register, control, errors, watch, setValue, contactReadOnly }: Props) {
  const titleId = watch('titleId');
  const sectorId = watch('sectorId');
  const organisationId = watch('organisationId');
  const [manualOrg, setManualOrg] = useState(() => !organisationId && !!watch('organisationName'));
  const title = options.titles.find((t) => t.id === titleId);
  const sector = options.sectors.find((s) => s.id === sectorId);
  const e = (k: keyof RegistrationForm) => errors[k]?.message as string | undefined;

  return (
    <>
      <fieldset className="space-y-5">
        <legend className="mb-1 flex items-center gap-2 text-base font-semibold">
          <UserRound className="h-5 w-5 text-primary" aria-hidden /> Personal information
        </legend>
        <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
          <Field label="Title" htmlFor="titleId" error={e('titleId')}>
            <NativeSelect {...register('titleId')} {...fieldA11y('titleId', e('titleId'))}>
              <option value="">Select…</option>
              {options.titles.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </NativeSelect>
          </Field>
          {title?.requiresDetail ? (
            <Field label="Specify title" htmlFor="titleOther" required error={e('titleOther')}>
              <Input {...register('titleOther')} {...fieldA11y('titleOther', e('titleOther'))} placeholder="e.g. Chief, Alhaji, Barr." autoComplete="honorific-prefix" />
            </Field>
          ) : <div className="hidden sm:block" />}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" htmlFor="firstName" required error={e('firstName')}>
            <Input {...register('firstName')} {...fieldA11y('firstName', e('firstName'))} autoComplete="given-name" autoCapitalize="words" />
          </Field>
          <Field label="Last name (surname)" htmlFor="lastName" required error={e('lastName')}>
            <Input {...register('lastName')} {...fieldA11y('lastName', e('lastName'))} autoComplete="family-name" autoCapitalize="words" />
          </Field>
          <Field label="Middle name" htmlFor="middleName" error={e('middleName')}>
            <Input {...register('middleName')} {...fieldA11y('middleName', e('middleName'))} autoComplete="additional-name" autoCapitalize="words" />
          </Field>
          <Field label="Official designation / job title" htmlFor="designation" required error={e('designation')}>
            <Input {...register('designation')} {...fieldA11y('designation', e('designation'))} list="designation-suggestions" placeholder="e.g. Director, ICT" autoComplete="organization-title" />
            <datalist id="designation-suggestions">
              {options.designations.map((d) => <option key={d} value={d} />)}
            </datalist>
          </Field>
          <Field label="Phone / WhatsApp number" htmlFor="phone" required error={e('phone')} hint="Nigerian numbers can start with 0 or +234.">
            <Input {...register('phone')} {...fieldA11y('phone', e('phone'), true)} type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" readOnly={contactReadOnly} />
          </Field>
          <Field label="Official email address" htmlFor="email" error={e('email')}>
            <Input {...register('email')} {...fieldA11y('email', e('email'))} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="name@organisation.gov.ng" readOnly={contactReadOnly} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Building2 className="h-5 w-5 text-primary" aria-hidden /> Stakeholder information
        </legend>
        <Field label="Stakeholder sector" htmlFor="sectorId" required error={e('sectorId')}>
          <NativeSelect {...register('sectorId')} {...fieldA11y('sectorId', e('sectorId'))}>
            <option value="">Select your sector…</option>
            {options.sectors.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </NativeSelect>
        </Field>
        {sector?.requiresDetail && (
          <Field label="Specify sector" htmlFor="sectorOther" required error={e('sectorOther')}>
            <Input {...register('sectorOther')} {...fieldA11y('sectorOther', e('sectorOther'))} placeholder="Describe your sector" />
          </Field>
        )}

        <Field
          label="Organisation / MDA name"
          htmlFor={manualOrg ? 'organisationName' : 'organisationId'}
          required
          error={e('organisationName') ?? e('organisationId')}
          hint={manualOrg ? 'Your ministry, department, agency, company, institution or association.' : 'Search the list, or choose “My organisation isn’t listed”.'}
        >
          {manualOrg ? (
            <div className="space-y-2">
              <Input {...register('organisationName')} {...fieldA11y('organisationName', e('organisationName'), true)} placeholder="e.g. Ministry of Local Government" autoComplete="organization" />
              {options.organisations.length > 0 && (
                <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => { setManualOrg(false); setValue('organisationName', ''); }}>
                  Choose from the list instead
                </button>
              )}
            </div>
          ) : (
            <Controller
              control={control}
              name="organisationId"
              render={({ field }) => (
                <Combobox
                  id="organisationId"
                  options={options.organisations}
                  grouped
                  value={field.value}
                  onChange={(v) => { field.onChange(v ?? ''); setValue('organisationName', '', { shouldValidate: false }); }}
                  placeholder="Search organisations…"
                  searchPlaceholder="Type to search…"
                  emptyText="Not found — use the option below."
                  invalid={!!(e('organisationName') ?? e('organisationId'))}
                  describedBy={e('organisationName') ? 'organisationId-error' : 'organisationId-hint'}
                  extraAction={{ label: 'My organisation isn’t listed', onSelect: () => { field.onChange(''); setManualOrg(true); setTimeout(() => document.getElementById('organisationName')?.focus(), 50); } }}
                />
              )}
            />
          )}
        </Field>

        <Field label="Ogun State LGA" htmlFor="lgaId" required error={e('lgaId')} hint="Choose “Not Applicable” or “State-wide” if your work is not tied to one LGA.">
          <Controller
            control={control}
            name="lgaId"
            render={({ field }) => (
              <Combobox
                id="lgaId"
                options={options.lgas}
                value={field.value}
                onChange={(v) => field.onChange(v ?? '')}
                placeholder="Select LGA…"
                searchPlaceholder="Search LGAs…"
                invalid={!!e('lgaId')}
                describedBy={e('lgaId') ? 'lgaId-error' : 'lgaId-hint'}
              />
            )}
          />
        </Field>
      </fieldset>
    </>
  );
}
