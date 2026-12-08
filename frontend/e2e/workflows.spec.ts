import { expect, request, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fillRegistration, login, roleEmail, SUPER_ADMIN, uniquePhone } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Workflow 1: participant registration, badge and download', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Critical National Information Infrastructure');
  await page.getByRole('link', { name: /register now/i }).first().click();
  await expect(page).toHaveURL(/\/register$/);

  await fillRegistration(page, { first: 'Adébáyọ̀', last: 'Ògúnlèyè', email: 'adebayo.e2e@example.gov.ng' });
  await page.getByTestId('submit-registration').click();

  await expect(page).toHaveURL(/\/registration\/confirmation\//);
  const badge = page.locator('#print-badge');
  await expect(badge).toBeVisible();
  await expect(badge).toContainText('Adébáyọ̀ Ògúnlèyè');
  const regNo = (await badge.getByText(/BITCNII26-\d{6}/).first().textContent())!.trim();
  expect(regNo).toMatch(/^BITCNII26-\d{6}$/);
  await expect(badge.locator('img[alt*="QR" i]')).toBeVisible();

  // Second registration gets a different, sequential number.
  await page.goto('/register');
  await fillRegistration(page, { first: 'Chiamaka', last: 'Okafor' });
  await page.getByTestId('submit-registration').click();
  await expect(page).toHaveURL(/\/registration\/confirmation\//);
  const regNo2 = (await page.locator('#print-badge').getByText(/BITCNII26-\d{6}/).first().textContent())!.trim();
  expect(regNo2).not.toBe(regNo);
  expect(Number(regNo2.slice(-6))).toBe(Number(regNo.slice(-6)) + 1);

  // Download the badge as an image and as a PDF.
  for (const kind of ['png', 'pdf']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(`download-${kind}`).click()]);
    expect(download.suggestedFilename()).toContain(regNo2);
  }

  // Duplicate prevention by email on the public form.
  await page.goto('/register');
  await fillRegistration(page, { first: 'Adebayo', last: 'Again', email: 'adebayo.e2e@example.gov.ng' });
  await page.getByTestId('submit-registration').click();
  await expect(page.getByText(/already registered|may already be registered/i).first()).toBeVisible();
});

test('Workflow 2: administrator dashboard, search, edit and export', async ({ page }) => {
  await login(page, SUPER_ADMIN.email, SUPER_ADMIN.password);
  await expect(page.getByTestId('kpis')).toContainText('Total registered');
  await expect(page.getByTestId('kpis')).toContainText('2');

  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Participants' }).click();
  await page.getByTestId('participant-search').fill('Okafor');
  await expect(page.getByTestId('participant-row')).toHaveCount(1);
  await page.getByTestId('participant-row').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chiamaka Okafor');

  await page.getByTestId('edit-participant').click();
  await page.getByLabel(/designation/i).fill('Head of Cybersecurity');
  await page.getByTestId('save-participant').click();
  await expect(page.getByText('Participant updated')).toBeVisible();
  await expect(page.getByText('Head of Cybersecurity')).toBeVisible();

  await page.goto('/admin/participants');
  for (const fmt of ['csv', 'xlsx', 'pdf']) {
    await page.getByTestId('export-menu').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(`export-filtered-participants-${fmt}`).click()]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${fmt}$`));
    const file = path.join(os.tmpdir(), `bitcnii-e2e.${fmt}`);
    await download.saveAs(file);
    const buf = readFileSync(file);
    if (fmt === 'csv') expect(buf.toString('utf8')).toContain('Head of Cybersecurity');
    if (fmt === 'pdf') expect(buf.subarray(0, 4).toString()).toBe('%PDF');
    if (fmt === 'xlsx') expect(buf.subarray(0, 2).toString()).toBe('PK');
  }
});

test('Workflow 3: dynamic stakeholder categories', async ({ page, browser }) => {
  const label = `E2E Sector ${Date.now()}`;
  await login(page, roleEmail('Event Administrator'));
  await page.goto('/admin/categories');
  await page.getByRole('button', { name: /Stakeholder Sectors/ }).click();
  await page.getByTestId('add-option').click();
  await page.getByTestId('option-label').fill(label);
  await page.getByTestId('save-option').click();
  await expect(page.getByTestId('option-list')).toContainText(label);

  const visitor = await browser.newPage();
  await visitor.goto('/register');
  await expect(visitor.getByLabel(/stakeholder sector/i).locator('option', { hasText: label })).toHaveCount(1);

  await page.getByRole('switch', { name: `Deactivate ${label}` }).click();
  await expect(page.getByText(`"${label}" deactivated`)).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByLabel(/stakeholder sector/i).locator('option').first()).toBeAttached();
  await expect(visitor.getByLabel(/stakeholder sector/i).locator('option', { hasText: label })).toHaveCount(0);
  await visitor.close();
});

test('Workflow 4: RBAC — Registration Officer', async ({ page, baseURL }) => {
  await login(page, roleEmail('Registration Officer'));
  const nav = page.getByRole('navigation', { name: 'Admin' });
  await expect(nav.getByRole('link', { name: 'Participants' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Check-in' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Roles & permissions' })).toHaveCount(0);

  // Permitted: manual check-in.
  await page.goto('/admin/check-in');
  await page.getByTestId('checkin-code').fill('BITCNII26-000001');
  await page.getByTestId('checkin-lookup').click();
  await page.getByTestId('confirm-check-in').click();
  await expect(page.getByTestId('checkin-result')).toHaveAttribute('data-outcome', 'success');

  // The UI blocks the page...
  await page.goto('/admin/users');
  await expect(page.getByTestId('not-authorised')).toBeVisible();

  // ...and the backend denies the API directly, using the officer's own session.
  const r = await page.request.get('/api/v1/admin/users');
  expect(r.status()).toBe(403);
  const csrf = (await page.context().cookies()).find((c) => c.name === 'bitcnii_csrf')!.value;
  const create = await page.request.post('/api/v1/admin/users', {
    headers: { 'X-CSRF-Token': csrf, Origin: baseURL! },
    data: { email: 'evil@test.local', fullName: 'Evil', roleIds: [] },
  });
  expect(create.status()).toBe(403);
  const roles = await page.request.post('/api/v1/admin/roles', { headers: { 'X-CSRF-Token': csrf, Origin: baseURL! }, data: { name: 'x', permissionKeys: [] } });
  expect(roles.status()).toBe(403);

  // Unauthenticated requests are rejected too.
  const anon = await request.newContext({ baseURL });
  expect((await anon.get('/api/v1/admin/users')).status()).toBe(401);
  await anon.dispose();
});

test('Workflow 5: event materials publish / unpublish', async ({ page, browser }) => {
  const title = `CNII Briefing ${Date.now()}`;
  const file = path.join(os.tmpdir(), 'cnii-briefing.pdf');
  writeFileSync(file, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

  await login(page, roleEmail('Content Manager'));
  await page.goto('/admin/materials');
  await page.getByTestId('upload-material').click();
  await page.getByTestId('material-file').setInputFiles(file);
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText('Material uploaded')).toBeVisible();
  const row = page.locator('li', { hasText: title });
  await expect(row.getByText('Draft')).toBeVisible();

  // Not public while a draft.
  const visitor = await browser.newPage();
  await visitor.goto('/#materials');
  await expect(visitor.getByText(title)).toHaveCount(0);

  await row.getByRole('button', { name: /Publish/ }).click();
  await expect(row.getByText('Published')).toBeVisible();

  await visitor.reload();
  const link = visitor.getByRole('link', { name: new RegExp(title) }).first();
  await expect(link).toBeVisible();
  const href = (await link.getAttribute('href'))!;
  const ok = await visitor.request.get(href);
  expect(ok.status()).toBe(200);
  expect((await ok.body()).subarray(0, 4).toString()).toBe('%PDF');

  await row.getByRole('button', { name: /Unpublish/ }).click();
  await expect(row.getByText('Draft')).toBeVisible();
  const denied = await visitor.request.get(href);
  expect(denied.status()).toBe(404);
  await visitor.reload();
  await expect(visitor.getByText(title)).toHaveCount(0);
  await visitor.close();
});
