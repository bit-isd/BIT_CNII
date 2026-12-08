import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { ConfirmProvider } from '@/components/ui/confirm';
import { AuthProvider } from '@/features/auth/auth';
import { ThemeProvider } from '@/lib/theme';
import eventFixture from './fixtures/event.json';
import optionsFixture from './fixtures/options.json';

export { eventFixture, optionsFixture };

type Handler = unknown | ((body: unknown, url: URL, init?: RequestInit) => { status?: number; body: unknown });

/** Stub window.fetch with a map of "METHOD /path" (or "/path" for GET) to response data. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    calls.push({ method, path, body });
    const h = routes[`${method} ${path}`] ?? (method === 'GET' ? routes[path] : undefined);
    if (h === undefined) return new Response(JSON.stringify({ error: { statusCode: 404, code: 'NOT_FOUND', message: 'Not found' } }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    const res = typeof h === 'function' ? (h as (b: unknown, u: URL, i?: RequestInit) => { status?: number; body: unknown })(body, url, init) : { status: 200, body: { data: h } };
    return new Response(JSON.stringify(res.body), { status: res.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

export function renderApp(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>
            <ConfirmProvider>{ui}</ConfirmProvider>
          </AuthProvider>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

export function adminUser(permissions: string[], overrides: Record<string, unknown> = {}) {
  return { id: 'u1', email: 'officer@test.local', fullName: 'Ada Officer', roles: ['Test'], isSuperAdmin: false, mustChangePassword: false, permissions, csrfToken: 'x', ...overrides };
}
