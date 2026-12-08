import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme-toggle';
import { AdminLayout, RequirePermission } from '@/layouts/AdminLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { HomePage } from '@/pages/public/HomePage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import { adminUser, eventFixture, mockApi, optionsFixture, renderApp } from './utils';

const publicRoutes = { '/public/events/current': eventFixture, '/public/registration/options': optionsFixture, '/public/materials': [] };

describe('theme', () => {
  it('toggles between light and dark and remembers the choice', async () => {
    mockApi({});
    renderApp(<ThemeToggle />);
    const btn = screen.getByTestId('theme-toggle');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await userEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('bitcnii-theme')).toBe('dark');
    expect(btn).toHaveAccessibleName('Switch to light theme');
    await userEvent.click(btn);
    expect(localStorage.getItem('bitcnii-theme')).toBe('light');
  });

  it('starts from the stored preference', () => {
    localStorage.setItem('bitcnii-theme', 'dark');
    mockApi({});
    renderApp(<ThemeToggle />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

describe('public website', () => {
  it('renders the landing page sections from the API, including the database agenda', async () => {
    mockApi(publicRoutes);
    renderApp(<Routes><Route element={<PublicLayout />}><Route index element={<HomePage />} /></Route></Routes>);
    expect(await screen.findByRole('heading', { level: 1, name: /Critical National Information Infrastructure/i })).toBeInTheDocument();
    expect(screen.getByText(/Countdown to commencement/i)).toBeInTheDocument();
    for (const item of eventFixture.agenda.slice(0, 3)) expect(screen.getAllByText(item.title).length).toBeGreaterThan(0);
    expect(eventFixture.agenda).toHaveLength(17);
    expect(screen.getAllByText(eventFixture.venue.name).length).toBeGreaterThan(0);
  });

  it('has primary navigation and register links', async () => {
    mockApi(publicRoutes);
    renderApp(<Routes><Route element={<PublicLayout />}><Route index element={<HomePage />} /></Route></Routes>);
    const [nav] = await screen.findAllByRole('navigation', { name: /main/i });
    for (const label of ['Programme', 'Venue', 'Objectives']) expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /register now/i })[0]).toHaveAttribute('href', '/register');
  });
});

describe('registration form', () => {
  it('lists dropdown options provided by the API (no hard-coded lists)', async () => {
    const options = structuredClone(optionsFixture);
    options.sectors.push({ id: '00000000-0000-4000-8000-000000000001', label: 'Newly Added Sector', requiresDetail: false });
    mockApi({ ...publicRoutes, '/public/registration/options': options });
    renderApp(<RegisterPage />);
    const sector = await screen.findByLabelText(/stakeholder sector/i);
    expect(within(sector).getByRole('option', { name: 'Newly Added Sector' })).toBeInTheDocument();
    expect(within(sector).getAllByRole('option')).toHaveLength(options.sectors.length + 1);
  });

  it('shows field errors and does not submit an incomplete form', async () => {
    const { calls } = mockApi(publicRoutes);
    renderApp(<RegisterPage />);
    await userEvent.click(await screen.findByTestId('submit-registration'));
    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText(/Select your stakeholder sector/)).toBeInTheDocument();
    expect(screen.getByText(/privacy notice/i, { selector: '[id$="-error"], p' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('asks for details when a sector marked "Other" is chosen', async () => {
    mockApi(publicRoutes);
    renderApp(<RegisterPage />);
    const other = optionsFixture.sectors.find((s) => s.requiresDetail);
    expect(other).toBeDefined();
    await userEvent.selectOptions(await screen.findByLabelText(/stakeholder sector/i), other!.id);
    expect(await screen.findByLabelText(/specify/i)).toBeInTheDocument();
  });
});

describe('admin role-based visibility', () => {
  const renderAdmin = (permissions: string[], route = '/admin') => {
    mockApi({ '/auth/me': adminUser(permissions) });
    return renderApp(
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<p>home</p>} />
          <Route path="users" element={<RequirePermission any={['users.read']}><p>users page</p></RequirePermission>} />
        </Route>
        <Route path="/admin/login" element={<p>login page</p>} />
      </Routes>,
      { route },
    );
  };

  it('shows only the menu items a Registration Officer may use', async () => {
    renderAdmin(['dashboard.view', 'participants.read', 'participants.create', 'checkin.perform']);
    const nav = await screen.findByRole('navigation', { name: /admin/i });
    expect(within(nav).getByRole('link', { name: 'Participants' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Check-in' })).toBeInTheDocument();
    for (const hidden of ['Users', 'Roles & permissions', 'Audit log', 'Event settings', 'Reports & exports']) {
      expect(within(nav).queryByRole('link', { name: hidden })).not.toBeInTheDocument();
    }
  });

  it('shows administration items to a user manager', async () => {
    renderAdmin(['dashboard.view', 'users.read', 'users.manage', 'roles.manage', 'audit.read']);
    const nav = await screen.findByRole('navigation', { name: /admin/i });
    expect(within(nav).getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Check-in' })).not.toBeInTheDocument();
  });

  it('blocks direct navigation to a page the role cannot use', async () => {
    renderAdmin(['dashboard.view'], '/admin/users');
    expect(await screen.findByTestId('not-authorised')).toBeInTheDocument();
    expect(screen.queryByText('users page')).not.toBeInTheDocument();
  });

  it('redirects to the login page without a session', async () => {
    mockApi({ '/auth/me': () => ({ status: 401, body: { error: { statusCode: 401, code: 'UNAUTHENTICATED', message: 'Sign in' } } }) });
    renderApp(<Routes><Route path="/admin" element={<AdminLayout />} /><Route path="/admin/login" element={<p>login page</p>} /></Routes>, { route: '/admin' });
    await waitFor(() => expect(screen.getByText('login page')).toBeInTheDocument());
  });
});
