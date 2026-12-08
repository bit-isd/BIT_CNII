import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLockup, Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { usePublicEvent } from '@/features/public-queries';
import { cn } from '@/lib/utils';

export const NAV = [
  { href: '/#home', label: 'Home' },
  { href: '/#about', label: 'About the Event' },
  { href: '/#objectives', label: 'Objectives' },
  { href: '/#stakeholders', label: 'Stakeholders' },
  { href: '/#agenda', label: 'Programme' },
  { href: '/#venue', label: 'Venue' },
  { href: '/#materials', label: 'Materials' },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { data: event } = usePublicEvent();

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  // Scroll to hash targets after client-side navigation.
  useEffect(() => {
    if (!location.hash) {
      window.scrollTo(0, 0);
      return;
    }
    const el = document.getElementById(location.hash.slice(1));
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth' }));
  }, [location.hash, location.pathname, location.hash ? event : null]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <div className="h-1 bg-gradient-to-r from-ogun-green via-ogun-gold to-ogun-green" aria-hidden />
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Link to="/#home" className="focus-ring flex min-w-0 items-center gap-3 rounded-md" aria-label="BIT–CNII 2026 home">
            <span className="hidden sm:block">
              <BrandLockup compact />
            </span>
            <span className="sm:hidden">
              <Logo which="bit" size={36} />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-bold text-primary">{event?.shortTitle ?? 'BIT–CNII 2026'}</span>
              <span className="block truncate text-[11px] text-muted-foreground">CNII Protection Stakeholder Engagement</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} to={n.href} className="focus-ring rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
                {n.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <NavLink to="/register">Register Now</NavLink>
            </Button>
            <Button variant="ghost" size="icon" className="xl:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'}>
              {open ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        <nav id="mobile-nav" aria-label="Main" className={cn('border-t bg-background xl:hidden', open ? 'block' : 'hidden')}>
          <ul className="container grid gap-1 py-3">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link to={n.href} className="focus-ring block rounded-md px-3 py-3 text-base font-medium hover:bg-accent">
                  {n.label}
                </Link>
              </li>
            ))}
            <li className="pt-2">
              <Button asChild size="lg" className="w-full">
                <Link to="/register">Register Now</Link>
              </Button>
            </li>
          </ul>
        </nav>
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t bg-ogun-slate text-slate-200">
        <div className="container grid gap-8 py-10 md:grid-cols-3">
          <div className="space-y-3">
            <BrandLockup />
            <p className="text-sm text-slate-300">{event?.hostStatement ?? 'Hosted by the Ogun State Bureau of Information Technology (BIT) in collaboration with the Nigerian Communications Commission (NCC).'}</p>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-ogun-gold">Event</h2>
            <ul className="space-y-1.5 text-sm">
              <li><Link className="hover:underline" to="/#agenda">Programme</Link></li>
              <li><Link className="hover:underline" to="/#venue">Venue & directions</Link></li>
              <li><Link className="hover:underline" to="/register">Register</Link></li>
              <li><Link className="hover:underline" to="/registration/find">Find my registration</Link></li>
              <li><Link className="hover:underline" to="/privacy">Privacy policy</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-ogun-gold">Contact</h2>
            {event?.contact.email || event?.contact.phone ? (
              <ul className="space-y-1.5 text-sm">
                {event.contact.name && <li>{event.contact.name}</li>}
                {event.contact.email && <li><a className="hover:underline" href={`mailto:${event.contact.email}`}>{event.contact.email}</a></li>}
                {event.contact.phone && <li><a className="hover:underline" href={`tel:${event.contact.phone.replace(/\s+/g, '')}`}>{event.contact.phone}</a></li>}
              </ul>
            ) : (
              <p className="text-sm text-slate-300">Contact details for the organising team will be published here.</p>
            )}
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container flex flex-col gap-1 py-4 text-xs text-slate-400 sm:flex-row sm:justify-between">
            <span>© {new Date().getFullYear()} Ogun State Bureau of Information Technology</span>
            <span>{event?.participationNote ?? 'Participation is strictly by invitation.'}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
