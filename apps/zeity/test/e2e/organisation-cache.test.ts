import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { waitForHydration } from '@nuxt/test-utils/e2e';
import type { Page } from '@playwright/test';
import { expect, test } from '@nuxt/test-utils/playwright';

const password = 'OrganisationCacheTests123!';

async function navigateUi(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page, page.url(), 'hydration');
}

async function expectOrganisationCached(
  page: Page,
  organisationId: string,
  organisationName: string,
) {
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('organisations') ?? '[]') as unknown[]),
    )
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: organisationId,
          name: organisationName,
          member: expect.objectContaining({ id: expect.any(String), role: 'owner' }),
        }),
      ]),
    );
}

test('restores the current organisation when the PWA is reopened', async ({
  browser,
  request,
}) => {
  const baseURL = new URL((await request.get('/')).url()).origin;
  const runId = randomUUID();
  const email = `organisation-cache-${runId}@example.com`;
  const organisationName = 'Cache Persistence';
  const userDataDir = test.info().outputPath('pwa-profile');
  let userCreated = false;
  let organisationId = '';
  let activeContext = await browser
    .browserType()
    .launchPersistentContext(userDataDir, { baseURL, headless: true });

  try {
    const registration = await activeContext.request.post('/api/auth/register', {
      data: { name: 'Organisation Cache User', email, password },
    });
    expect(registration.status()).toBe(201);
    userCreated = true;

    const creation = await activeContext.request.post('/api/organisation', {
      data: { name: organisationName },
    });
    expect(creation.status()).toBe(200);
    organisationId = (await creation.json()).id;

    const firstPage = await activeContext.newPage();
    await navigateUi(firstPage, '/time');
    await expect(firstPage.locator('header').getByText('CP', { exact: true })).toBeVisible();
    await expectOrganisationCached(firstPage, organisationId, organisationName);
    await expect
      .poll(() => firstPage.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await activeContext.close();
    activeContext = await browser
      .browserType()
      .launchPersistentContext(userDataDir, { baseURL, headless: true });

    const reopenedPage = await activeContext.newPage();
    await reopenedPage.route('**/api/user/current', route => route.abort());
    await navigateUi(reopenedPage, '/');

    await expect(reopenedPage.locator('header').getByText('CP', { exact: true })).toBeVisible();
    await expectOrganisationCached(reopenedPage, organisationId, organisationName);
    await expect
      .poll(() => reopenedPage.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await reopenedPage.getByRole('button', { name: 'Organisation Cache User' }).click();
    await reopenedPage.getByRole('menuitem', { name: 'Logout' }).click();

    await expect(reopenedPage).toHaveURL(/\/auth$/);
    await expect
      .poll(async () =>
        (await activeContext.cookies(baseURL)).some(cookie => cookie.name === 'organisation'),
      )
      .toBe(false);
  } finally {
    try {
      if (userCreated) {
        const login = await activeContext.request.post('/api/auth/login', {
          data: { email, password },
        });
        expect(login.status()).toBe(201);
      }

      if (organisationId) {
        const deletion = await activeContext.request.delete(`/api/organisation/${organisationId}`);
        expect(deletion.status()).toBe(204);
      }

      if (userCreated) {
        const deletion = await activeContext.request.delete('/api/user/current');
        expect(deletion.status()).toBe(204);
      }
    } finally {
      await activeContext.close();
      await rm(userDataDir, { recursive: true, force: true });
    }
  }
});
