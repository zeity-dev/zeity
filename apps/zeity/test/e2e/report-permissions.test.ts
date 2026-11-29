import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { startOfDay, subDays } from 'date-fns';
import { waitForHydration } from '@nuxt/test-utils/e2e';
import { expect, test } from '@nuxt/test-utils/playwright';
import type { BrowserContext, Page } from '@playwright/test';

const password = 'ReportPermissionTests123!';
const hour = 60 * 60 * 1000;
const contexts: BrowserContext[] = [];
const organisations: Array<{
  id: string;
  owner: BrowserContext;
}> = [];

async function register(context: BrowserContext, name: string, email: string) {
  const response = await context.request.post('/api/auth/register', {
    data: { name, email, password },
  });
  if (response.status() !== 201) {
    await context.close();
  }
  expect(response.status()).toBe(201);
  contexts.push(context);
}

async function selectOrganisation(context: BrowserContext, baseURL: string, orgId: string) {
  await context.addCookies([
    {
      name: 'organisation',
      value: orgId,
      url: baseURL,
      sameSite: 'Lax',
    },
  ]);
}

async function navigateUi(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page, page.url(), 'hydration');
}

async function createTime(context: BrowserContext, start: string, duration: number, notes: string) {
  const response = await context.request.post('/api/times', {
    data: { start, duration, notes },
  });
  expect(response.status()).toBe(200);
}

async function selectPreviousDay(page: Page) {
  const responsePromise = page.waitForResponse(
    response =>
      response.url().includes('/api/times') &&
      response.request().method() === 'GET' &&
      new URL(response.url()).searchParams.has('rangeStart'),
  );

  await page.getByRole('button', { name: /^yesterday$/i }).click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
}

async function downloadJsonReport(page: Page) {
  await page.getByTestId('report-format').click();
  await page.getByRole('option', { name: 'JSON', exact: true }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();

  return JSON.parse(await readFile(path as string, 'utf8')) as Array<{
    user: string | null;
    notes: string;
    duration: number;
  }>;
}

async function expectReportAccess(
  context: BrowserContext,
  expectedDuration: number,
  expectedNotes: readonly string[],
  privileged: boolean,
) {
  const page = await context.newPage();
  await navigateUi(page, '/reports');
  await selectPreviousDay(page);

  await expect(page.getByTestId('report-summary-duration')).toHaveAttribute(
    'data-duration',
    String(expectedDuration),
  );

  if (privileged) {
    await expect(page.getByText('Members', { exact: true })).toBeVisible();
    await expect(page.getByText('Teams', { exact: true })).toBeVisible();
  } else {
    await expect(page.getByText('Members', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Teams', { exact: true })).toHaveCount(0);
  }

  const report = await downloadJsonReport(page);
  expect(report.map(item => item.notes).toSorted()).toEqual([...expectedNotes].toSorted());
  expect(report.every(item => !item.notes.endsWith('-today'))).toBe(true);
  expect(report.reduce((sum, item) => sum + item.duration, 0)).toBe(
    expectedNotes.length === 1 ? 3 * hour : 6 * hour,
  );
  await page.close();
}

test.describe('Report permissions', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterAll(async () => {
    const deletionResponses = await Promise.all(
      organisations.map(organisation =>
        organisation.owner.request.delete(`/api/organisation/${organisation.id}`),
      ),
    );
    expect(deletionResponses.map(response => response.status())).toEqual(
      organisations.map(() => 204),
    );

    await Promise.all(
      contexts.map(async context => {
        try {
          const response = await context.request.delete('/api/user/current');
          expect(response.status()).toBe(204);
        } finally {
          await context.close();
        }
      }),
    );
  });

  test('members see only their own times while owners and admins see all times', async ({
    browser,
    request,
  }) => {
    const baseURL = new URL((await request.get('/')).url()).origin;
    const runId = randomUUID();
    const organisationName = `Report Permissions ${runId}`;
    let organisationId = '';
    const users = {
      owner: {
        email: `report-owner-${runId}@example.com`,
        name: 'Report Owner',
        yesterday: 1 * hour,
      },
      admin: {
        email: `report-admin-${runId}@example.com`,
        name: 'Report Admin',
        yesterday: 2 * hour,
      },
      member: {
        email: `report-member-${runId}@example.com`,
        name: 'Report Member',
        yesterday: 3 * hour,
      },
    } as const;

    const ownerContext = await browser.newContext({
      baseURL,
      recordVideo: process.env.CI
        ? undefined
        : {
            dir: test.info().outputPath('videos'),
            size: { width: 1280, height: 720 },
          },
    });
    const adminContext = await browser.newContext({
      baseURL,
      recordVideo: process.env.CI
        ? undefined
        : {
            dir: test.info().outputPath('videos'),
            size: { width: 1280, height: 720 },
          },
    });
    const memberContext = await browser.newContext({
      baseURL,
      recordVideo: process.env.CI
        ? undefined
        : {
            dir: test.info().outputPath('videos'),
            size: { width: 1280, height: 720 },
          },
    });
    const owner = ownerContext;

    await test.step('creates one organisation with owner, admin and member roles', async () => {
      await Promise.all([
        register(owner, users.owner.name, users.owner.email),
        register(adminContext, users.admin.name, users.admin.email),
        register(memberContext, users.member.name, users.member.email),
      ]);

      const organisationResponse = await owner.request.post('/api/organisation', {
        data: { name: organisationName },
      });
      expect(organisationResponse.status()).toBe(200);
      organisationId = (await organisationResponse.json()).id;
      organisations.push({ id: organisationId, owner });

      const inviteResponses = await Promise.all(
        [users.admin.email, users.member.email].map(email =>
          owner.request.post(`/api/organisation/${organisationId}/invite`, {
            data: { email },
          }),
        ),
      );
      expect(inviteResponses.map(response => response.status())).toEqual([200, 200]);

      const acceptResponses = await Promise.all(
        [adminContext, memberContext].map(async context => {
          const invitesResponse = await context.request.get('/api/user/invites');
          const invites = (await invitesResponse.json()) as Array<{ id: string }>;
          expect(invites).toHaveLength(1);

          return context.request.post('/api/user/invites/accept', {
            data: { inviteId: invites[0]?.id },
          });
        }),
      );
      expect(acceptResponses.map(response => response.status())).toEqual([200, 200]);

      const membersResponse = await owner.request.get(`/api/organisation/${organisationId}/member`);
      const members = (await membersResponse.json()).items as Array<{
        id: string;
        user: { email: string };
      }>;
      const adminMember = members.find(member => member.user.email === users.admin.email);
      expect(adminMember).toBeDefined();

      const roleResponse = await owner.request.patch(
        `/api/organisation/${organisationId}/member/${adminMember?.id}`,
        { data: { role: 'admin' } },
      );
      expect(roleResponse.status()).toBe(200);

      await Promise.all(
        [owner, adminContext, memberContext].map(context =>
          selectOrganisation(context, baseURL, organisationId),
        ),
      );
    });

    const today = startOfDay(new Date());
    const yesterday = subDays(today, 1);
    const yesterdayAtNoon = new Date(yesterday);
    yesterdayAtNoon.setHours(12);
    const todayAtNoon = new Date(today);
    todayAtNoon.setHours(12);

    await test.step('records times inside and outside the selected period for every member', async () => {
      await Promise.all(
        [
          ['owner', owner],
          ['admin', adminContext],
          ['member', memberContext],
        ].flatMap(([role, context]) => [
          createTime(
            context as BrowserContext,
            yesterdayAtNoon.toISOString(),
            users[role as keyof typeof users].yesterday,
            `${role}-yesterday`,
          ),
          createTime(
            context as BrowserContext,
            todayAtNoon.toISOString(),
            8 * hour,
            `${role}-today`,
          ),
        ]),
      );
    });

    const allNotes = ['owner-yesterday', 'admin-yesterday', 'member-yesterday'] as const;
    await test.step('member sees only their own report times', () =>
      expectReportAccess(memberContext, 3 * hour, ['member-yesterday'], false));
    await test.step('admin sees report times for every member', () =>
      expectReportAccess(adminContext, 6 * hour, allNotes, true));
    await test.step('owner sees report times for every member', () =>
      expectReportAccess(owner, 6 * hour, allNotes, true));
  });
});
