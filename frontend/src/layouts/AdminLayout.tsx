import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, CalendarClock, ChevronRight, ClipboardCheck, FileSpreadsheet, FileText, FolderCog, Globe, KeyRound, LayoutDashboard, ListChecks, LogOut, Menu,
  ScrollText, Settings, ShieldCheck, UserCog, UserRound, Users, X, type LucideIcon,
} from 'lucide-react';
import { Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Skeleton } from '@/components/ui/primitives';
import { P, useAuth } from '@/features/auth/auth';
import { IdleLogout } from '@/features/auth/IdleLogout';
import { cn, initials } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  any: string[];
  end?: boolean;
}

export const ADMIN_NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, any: [P.DASHBOARD_VIEW], end: true }],
  },
  {
    section: 'Registration',
    items: [
      { to: '/admin/participants', label: 'Participants', icon: Users, any: [P.PARTICIPANTS_READ] },
      { to: '/admin/check-in', label: 'Check-in', icon: ClipboardCheck, any: [P.CHECKIN_PERFORM] },
      { to: '/admin/reports', label: 'Reports & exports', icon: FileSpreadsheet, any: [P.EXPORTS_RUN] },
      { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, any: [P.ANALYTICS_VIEW] },
    ],
  },
  {
    section: 'Event',
    items: [
      { to: '/admin/event', label: 'Event settings', icon: Settings, any: [P.EVENT_MANAGE, P.CONTENT_MANAGE] },
      { to: '/admin/agenda', label: 'Agenda', icon: CalendarClock, any: [P.AGENDA_MANAGE] },
      { to: '/admin/materials', label: 'Materials', icon: FileText, any: [P.MATERIALS_MANAGE] },
      { to: '/admin/categories', label: 'Dropdown lists', icon: ListChecks, any: [P.CATEGORIES_MANAGE] },
    ],
  },
  {
    section: 'Administration',
    items: [
      { to: '/admin/users', label: 'Users', icon: UserCog, any: [P.USERS_READ] },
      { to: '/admin/roles', label: 'Roles & permissions', icon: ShieldCheck, any: [P.ROLES_MANAGE] },
      { to: '/admin/audit', label: 'Audit log', icon: ScrollText, any: [P.AUDIT_READ] },
      { to: '/admin/system', label: 'System settings', icon: FolderCog, any: [P.SYSTEM_SETTINGS] },
    ],
  },
];

const LABELS: Record<string, string> = Object.fromEntries(ADMIN_NAV.flatMap((s) => s.items.map((i) => [i.to, i.label])));
LABELS['/admin/profile'] = 'My profile';
LABELS['/admin/participants/new'] = 'New registration';

function Breadcrumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  const crumbs: { to: string; label: string }[] = [{ to: '/admin', label: 'Admin' }];
  let acc = '';
  for (const p of parts) {
    acc += `/${p}`;
    if (acc === '/admin') continue;
    crumbs.push({ to: acc, label: LABELS[acc] ?? (/^[0-9a-f-]{36}$/.test(p) ? 'Details' : p.replace(/-/g, ' ')) });
  }
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-1 text-sm text-muted-foreground">
        {crumbs.map((c, i) => (
          <li key={c.to} className="flex min-w-0 items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            {i === crumbs.length - 1 ? <span aria-current="page" className="truncate font-medium capitalize text-foreground">{c.label}</span> : <Link to={c.to} className="truncate capitalize hover:text-foreground">{c.label}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { canAny } = useAuth();
  return (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {ADMIN_NAV.map((s) => {
        const items = s.items.filter((i) => canAny(...i.any));
        if (!items.length) return null;
        return (
          <div key={s.section}>
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.section}</p>
            <ul className="space-y-0.5">
              {items.map((i) => (
                <li key={i.to}>
                  <NavLink
                    to={i.to}
                    end={i.end}
                    onClick={onNavigate}
                    className={({ isActive }) => cn('focus-ring flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}
                  >
                    <i.icon className="h-4 w-4" aria-hidden />
                    {i.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function AdminLayout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);

  if (loading) return <div className="p-8"><Skeleton className="h-10 w-48" /></div>;
  if (!user) return <Navigate to={`/admin/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (user.mustChangePassword) return <Navigate to="/admin/change-password" replace />;

  const brand = (
    <Link to="/admin" className="flex items-center gap-2 px-4 py-4">
      <Logo which="bit" size={34} />
      <span className="leading-tight">
        <span className="block text-sm font-bold text-primary">BIT–CNII 2026</span>
        <span className="block text-[11px] text-muted-foreground">Administration portal</span>
      </span>
    </Link>
  );

  return (
    <div className="flex min-h-screen bg-muted/30">
      <IdleLogout />
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-background lg:flex">
        {brand}
        <Sidebar />
        <div className="border-t p-3">
          <Button asChild variant="ghost" size="sm" className="w-full justify-start"><Link to="/" target="_blank"><Globe /> View public website</Link></Button>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-background shadow-xl">
            <div className="flex items-center justify-between pr-2">{brand}<Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close menu"><X /></Button></div>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/95 px-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></Button>
            <Breadcrumbs />
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="focus-ring flex items-center gap-2 rounded-full p-1 pr-2 hover:bg-accent" aria-label="Account menu" data-testid="user-menu">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{initials(user.fullName)}</span>
                  <span className="hidden max-w-[10rem] truncate text-sm font-medium sm:block">{user.fullName}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60">
                <DropdownMenuLabel>
                  <span className="block truncate text-sm text-foreground">{user.fullName}</span>
                  <span className="block truncate font-normal">{user.roles.join(', ')}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/admin/profile')}><UserRound /> My profile</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/admin/change-password')}><KeyRound /> Change password</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void logout().then(() => navigate('/admin/login', { replace: true }))} data-testid="logout"><LogOut /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Route-level permission gate (the API enforces the same rules independently). */
export function RequirePermission({ any, children }: { any: string[]; children: ReactNode }) {
  const { canAny } = useAuth();
  if (!canAny(...any)) {
    return (
      <div className="mx-auto max-w-md py-20 text-center" data-testid="not-authorised">
        <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden />
        <h1 className="text-xl font-semibold">Not authorised</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your role does not include access to this page. Contact a system administrator if you need it.</p>
        <Button asChild variant="outline" className="mt-6"><Link to="/admin">Back to dashboard</Link></Button>
      </div>
    );
  }
  return <>{children}</>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | BIT–CNII Admin`;
  }, [title]);
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
