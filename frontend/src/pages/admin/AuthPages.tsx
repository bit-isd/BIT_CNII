import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Field, fieldA11y, Input } from '@/components/ui/form-controls';
import { Card } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/auth';
import { PageHeader } from '@/layouts/AdminLayout';
import { api, ApiError, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { AuthUser } from '@/types';

export const PASSWORD_RULE = 'At least 12 characters with upper-case, lower-case, a number and a symbol.';
export const strongPassword = z
  .string()
  .min(12, PASSWORD_RULE)
  .max(128)
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p), PASSWORD_RULE);

function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | BIT–CNII Admin`;
  }, [title]);
  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <div className="h-1 bg-gradient-to-r from-ogun-green via-ogun-gold to-ogun-green" aria-hidden />
      <div className="flex justify-end p-3"><ThemeToggle /></div>
      <div className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:items-center">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo which="bit" size={64} />
            <h1 className="mt-4 text-xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <Card className="p-6">{children}</Card>
          <p className="mt-6 text-center text-xs text-muted-foreground">Authorised personnel only. All activity is logged.</p>
        </div>
      </div>
    </div>
  );
}

// forwardRef is required so react-hook-form's register() can read the input's value.
const PasswordInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { id: string }>(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} ref={ref} type={show ? 'text' : 'password'} className="pr-11" />
      <button type="button" onClick={() => setShow((s) => !s)} className="focus-ring absolute right-1 top-1/2 -translate-y-1/2 rounded p-2 text-muted-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});

function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="flex gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{errorMessage(error)}</p>;
}

const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Password is required') });

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const m = useMutation({ mutationFn: (v: z.infer<typeof loginSchema>) => login(v.email, v.password) });
  const next = params.get('next');
  const safeNext = next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';

  if (user) return <Navigate to={user.mustChangePassword ? '/admin/change-password' : safeNext} replace />;
  const reason = params.get('reason');
  const err = form.formState.errors;
  return (
    <AuthShell title="Administration portal" subtitle="BIT–CNII 2026 Event & Registration Management">
      <form
        onSubmit={form.handleSubmit((v) => m.mutate(v, { onSuccess: (u) => navigate(u.mustChangePassword ? '/admin/change-password' : safeNext, { replace: true }) }))}
        className="space-y-4"
        noValidate
      >
        {reason === 'idle' && !m.error && <p className="rounded-md bg-muted p-3 text-sm" role="status">You were signed out after an hour of inactivity.</p>}
        <ErrorBox error={m.error} />
        <Field label="Email address" htmlFor="email" required error={err.email?.message}>
          <Input {...form.register('email')} {...fieldA11y('email', err.email?.message)} type="email" autoComplete="username" autoFocus />
        </Field>
        <Field label="Password" htmlFor="password" required error={err.password?.message}>
          <PasswordInput {...form.register('password')} {...fieldA11y('password', err.password?.message)} autoComplete="current-password" />
        </Field>
        <Button type="submit" className="w-full" loading={m.isPending} data-testid="login-submit">Sign in</Button>
        <div className="text-center"><Link to="/admin/forgot-password" className="text-sm text-primary hover:underline">Forgot your password?</Link></div>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email') })), defaultValues: { email: '' } });
  const m = useMutation({ mutationFn: (v: { email: string }) => api<{ message: string }>('/auth/password/forgot', { method: 'POST', body: v }) });
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a single-use reset link.">
      {m.isSuccess ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
          <p className="text-sm">{m.data.message}</p>
          <p className="text-xs text-muted-foreground">No email? Ask a system administrator to reset your password from the Users page.</p>
          <Button asChild variant="outline" className="w-full"><Link to="/admin/login">Back to sign in</Link></Button>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          <ErrorBox error={m.error} />
          <Field label="Email address" htmlFor="email" required error={form.formState.errors.email?.message}>
            <Input {...form.register('email')} {...fieldA11y('email', form.formState.errors.email?.message)} type="email" autoComplete="username" />
          </Field>
          <Button type="submit" className="w-full" loading={m.isPending}>Send reset link</Button>
          <div className="text-center"><Link to="/admin/login" className="text-sm text-primary hover:underline">Back to sign in</Link></div>
        </form>
      )}
    </AuthShell>
  );
}

const resetSchema = z.object({ password: strongPassword, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof resetSchema>) => api('/auth/password/reset', { method: 'POST', body: { token, password: v.password } }),
    onSuccess: () => {
      toast.success('Password updated. Please sign in.');
      navigate('/admin/login', { replace: true });
    },
  });
  const err = form.formState.errors;
  return (
    <AuthShell title="Choose a new password" subtitle={PASSWORD_RULE}>
      {!token ? <p className="text-sm text-destructive">This link is missing its token. Request a new reset link.</p> : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          <ErrorBox error={m.error} />
          <Field label="New password" htmlFor="password" required error={err.password?.message}>
            <PasswordInput {...form.register('password')} {...fieldA11y('password', err.password?.message)} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" required error={err.confirm?.message}>
            <PasswordInput {...form.register('confirm')} {...fieldA11y('confirm', err.confirm?.message)} autoComplete="new-password" />
          </Field>
          <Button type="submit" className="w-full" loading={m.isPending}>Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}

const changeSchema = z
  .object({ currentPassword: z.string().min(1, 'Required'), newPassword: strongPassword, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function ChangePasswordPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof changeSchema>>({ resolver: zodResolver(changeSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof changeSchema>) => api<AuthUser>('/auth/password/change', { method: 'POST', body: { currentPassword: v.currentPassword, newPassword: v.newPassword } }),
    onSuccess: (u) => {
      setUser(u);
      toast.success('Password changed. Other sessions were signed out.');
      navigate('/admin', { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields) for (const [k, msg] of Object.entries(e.fields)) form.setError(k as 'currentPassword', { message: msg });
    },
  });
  if (!user) return <Navigate to="/admin/login" replace />;
  const err = form.formState.errors;
  return (
    <AuthShell title={user.mustChangePassword ? 'Set a new password to continue' : 'Change password'} subtitle={PASSWORD_RULE}>
      <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
        {user.mustChangePassword && <p className="flex gap-2 rounded-md bg-warning/10 p-3 text-sm"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-warning" />For security, you must replace your temporary password before using the portal.</p>}
        <ErrorBox error={m.error instanceof ApiError && m.error.fields ? null : m.error} />
        <Field label="Current password" htmlFor="currentPassword" required error={err.currentPassword?.message}>
          <PasswordInput {...form.register('currentPassword')} {...fieldA11y('currentPassword', err.currentPassword?.message)} autoComplete="current-password" />
        </Field>
        <Field label="New password" htmlFor="newPassword" required error={err.newPassword?.message}>
          <PasswordInput {...form.register('newPassword')} {...fieldA11y('newPassword', err.newPassword?.message)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm" required error={err.confirm?.message}>
          <PasswordInput {...form.register('confirm')} {...fieldA11y('confirm', err.confirm?.message)} autoComplete="new-password" />
        </Field>
        <Button type="submit" className="w-full" loading={m.isPending} data-testid="change-password-submit">Save new password</Button>
        {user.mustChangePassword ? (
          <Button type="button" variant="ghost" className="w-full" onClick={() => void logout().then(() => navigate('/admin/login'))}>Sign out</Button>
        ) : (
          <Button asChild variant="ghost" className="w-full"><Link to="/admin">Cancel</Link></Button>
        )}
      </form>
    </AuthShell>
  );
}

const profileSchema = z.object({ fullName: z.string().trim().min(2, 'Name is too short').max(150), phone: z.string().trim().max(20).optional() });

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const form = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { fullName: user?.fullName ?? '', phone: user?.phone ?? '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof profileSchema>) => api<{ fullName: string; phone: string | null }>('/auth/profile', { method: 'PATCH', body: v }),
    onSuccess: (r) => {
      if (user) setUser({ ...user, ...r });
      toast.success('Profile updated');
    },
  });
  if (!user) return null;
  return (
    <div className="max-w-2xl">
      <PageHeader title="My profile" description="Your administrator account details." />
      <Card className="p-6">
        <dl className="mb-6 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium">{user.email}</dd></div>
          <div><dt className="text-muted-foreground">Roles</dt><dd className="font-medium">{user.roles.join(', ')}</dd></div>
          <div><dt className="text-muted-foreground">Last sign-in</dt><dd className="font-medium">{formatDateTime(user.lastLoginAt) || '—'}</dd></div>
          <div><dt className="text-muted-foreground">Permissions</dt><dd className="font-medium">{user.permissions.length}</dd></div>
        </dl>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          <ErrorBox error={m.error} />
          <Field label="Full name" htmlFor="fullName" required error={form.formState.errors.fullName?.message}>
            <Input {...form.register('fullName')} {...fieldA11y('fullName', form.formState.errors.fullName?.message)} />
          </Field>
          <Field label="Phone" htmlFor="phone" error={form.formState.errors.phone?.message}>
            <Input {...form.register('phone')} {...fieldA11y('phone', form.formState.errors.phone?.message)} type="tel" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" loading={m.isPending}>Save profile</Button>
            <Button asChild variant="outline"><Link to="/admin/change-password">Change password</Link></Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
