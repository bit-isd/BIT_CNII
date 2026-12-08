import { expect, type Page } from '@playwright/test';

export const SUPER_ADMIN = { email: 'superadmin@test.local', password: 'SuperAdmin!Test2026' };
export const PASSWORD = 'Str0ng!Passw0rd#2026';
export const roleEmail = (role: string) => `${role.toLowerCase().replace(/\s+/g, '.')}@test.local`;

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill(email);
  await page.locator('#password').fill(password);
  await page.getByTestId('login-submit').click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
}

let phoneSeq = 0;
export const uniquePhone = () => `0803${String(Date.now() + phoneSeq++).slice(-7)}`;

/** Fill the public registration form. Returns the values used. */
export async function fillRegistration(page: Page, o: { first: string; last: string; sector?: string; phone?: string; email?: string }) {
  await page.getByLabel('First name').fill(o.first);
  await page.getByLabel(/Last name/).fill(o.last);
  await page.getByLabel(/designation/i).fill('Director, ICT');
  await page.getByLabel(/Phone \/ WhatsApp/).fill(o.phone ?? uniquePhone());
  if (o.email) await page.getByLabel(/email/i).fill(o.email);
  if (o.sector) await page.getByLabel(/stakeholder sector/i).selectOption({ label: o.sector });
  else await page.getByLabel(/stakeholder sector/i).selectOption({ index: 1 });
  await page.locator('#organisationId').click();
  await page.keyboard.type('Bureau of Information');
  await page.keyboard.press('Enter');
  await page.locator('#lgaId').click();
  await page.keyboard.type('Abeokuta South');
  await page.keyboard.press('Enter');
  await page.locator('#privacyAccepted').click();
}
