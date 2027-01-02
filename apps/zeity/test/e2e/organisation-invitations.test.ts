import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { waitForHydration } from '@nuxt/test-utils/e2e';
import {
  request as playwrightRequest,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { expect, test } from '@nuxt/test-utils/playwright';

const password = 'OrganisationTests123!';
const runId = randomUUID();
const organisationName = `Invitation E2E ${runId}`;
const emails = {
  owner: `invitation-owner-${runId}@example.com`,
  emailAccepted: `invitation-email-accepted-${runId}@example.com`,
  emailRejected: `invitation-email-rejected-${runId}@example.com`,
  linkAccepted: `invitation-link-accepted-${runId}@example.com`,
  linkRejected: `invitation-link-rejected-${runId}@example.com`,
} as const;

const contexts: APIRequestContext[] = [];
const browserContexts: BrowserContext[] = [];
let organisationId = '';
let organisationOwner: APIRequestContext | undefined;
let browserOrganisationId = '';
let browserOrganisationOwner: BrowserContext | undefined;

async function register(baseURL: string, name: string, email: string) {
  const context = await playwrightRequest.newContext({ baseURL });

  const response = await context.post('/api/auth/register', {
    data: { name, email, password },
  });
  if (response.status() !== 201) {
    await context.dispose();
  }
  expect(response.status()).toBe(201);
  contexts.push(context);

  return context;
}

async function generateEmailInviteToken(inviteId: string) {
  const secret = process.env.ZEITY_JWT_SECRET || 'supersecret';
  return new SignJWT({ inviteId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('zeity')
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(new TextEncoder().encode(secret));
}

async function registerThroughUi(page: Page, name: string, email: string) {
  await navigateUi(page, '/auth?tab=register');
  await page.getByRole('tab', { name: 'Register' }).click();
  await page.getByTestId('email-input').fill(email);
  await page.getByTestId('name-input').fill(name);
  await page.getByTestId('continue-button').click();
  await page.getByTestId('password-input').fill(password);
  await page.getByTestId('confirm-password-input').fill(password);
  await page.getByTestId('submit-button').click();
  await expect(page).toHaveURL(/\/user\/verify$/);
}

async function navigateUi(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page, page.url(), 'hydration');
}

async function createBrowserUserContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({
    baseURL,
    recordVideo: process.env.CI
      ? undefined
      : {
          dir: test.info().outputPath('videos'),
          size: { width: 1280, height: 720 },
        },
  });
  browserContexts.push(context);
  return context;
}

test.describe('Organisation invitations', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterAll(async () => {
    if (organisationId && organisationOwner) {
      const response = await organisationOwner.delete(`/api/organisation/${organisationId}`);
      expect(response.status()).toBe(204);
    }

    await Promise.all(
      contexts.map(async context => {
        const response = await context.delete('/api/user/current');
        expect(response.status()).toBe(204);
        await context.dispose();
      }),
    );

    if (browserOrganisationId && browserOrganisationOwner) {
      const response = await browserOrganisationOwner.request.delete(
        `/api/organisation/${browserOrganisationId}`,
      );
      expect(response.status()).toBe(204);
    }

    await Promise.all(
      browserContexts.map(async context => {
        const response = await context.request.delete('/api/user/current');
        expect(response.status()).toBe(204);
        await context.close();
      }),
    );
  });

  test('creates an organisation and supports API and frontend invitation outcomes', async ({
    request,
    browser,
  }) => {
    const baseURL = new URL((await request.get('/')).url()).origin;

    const owner = await register(baseURL, 'Invitation Owner', emails.owner);
    const emailAccepted = await register(baseURL, 'Email Accepted', emails.emailAccepted);
    const emailRejected = await register(baseURL, 'Email Rejected', emails.emailRejected);
    const linkAccepted = await register(baseURL, 'Link Accepted', emails.linkAccepted);
    const linkRejected = await register(baseURL, 'Link Rejected', emails.linkRejected);

    await test.step('the registered user creates an organisation as owner', async () => {
      const response = await owner.post('/api/organisation', {
        data: { name: organisationName },
      });
      expect(response.status()).toBe(200);
      organisationId = (await response.json()).id;
      organisationOwner = owner;

      const currentUser = await owner.get('/api/user/current');
      expect(await currentUser.json()).toMatchObject({
        user: { email: emails.owner },
        organisations: [{ id: organisationId, member: { role: 'owner' } }],
      });

      await test.step('offers complete organisation invitation click paths in the frontend', async () => {
        const uiRunId = randomUUID();
        const uiOrganisationName = `Invitation UI ${uiRunId}`;
        const uiEmails = {
          owner: `invitation-ui-owner-${uiRunId}@example.com`,
          emailAccepted: `invitation-ui-email-accepted-${uiRunId}@example.com`,
          emailRejected: `invitation-ui-email-rejected-${uiRunId}@example.com`,
          linkAccepted: `invitation-ui-link-accepted-${uiRunId}@example.com`,
          linkRejected: `invitation-ui-link-rejected-${uiRunId}@example.com`,
        } as const;

        const ownerContext = await createBrowserUserContext(browser, baseURL);
        const emailAcceptedContext = await createBrowserUserContext(browser, baseURL);
        const emailRejectedContext = await createBrowserUserContext(browser, baseURL);
        const linkAcceptedContext = await createBrowserUserContext(browser, baseURL);
        const linkRejectedContext = await createBrowserUserContext(browser, baseURL);
        const ownerPage = await ownerContext.newPage();
        const emailAcceptedPage = await emailAcceptedContext.newPage();
        const emailRejectedPage = await emailRejectedContext.newPage();
        const linkAcceptedPage = await linkAcceptedContext.newPage();
        const linkRejectedPage = await linkRejectedContext.newPage();

        await test.step('registers users and creates the organisation through visible forms', async () => {
          await registerThroughUi(ownerPage, 'UI Owner', uiEmails.owner);
          await registerThroughUi(emailAcceptedPage, 'UI Email Accepted', uiEmails.emailAccepted);
          await registerThroughUi(emailRejectedPage, 'UI Email Rejected', uiEmails.emailRejected);
          await registerThroughUi(linkAcceptedPage, 'UI Link Accepted', uiEmails.linkAccepted);
          await registerThroughUi(linkRejectedPage, 'UI Link Rejected', uiEmails.linkRejected);

          await navigateUi(ownerPage, '/organisations/create');
          await ownerPage.getByLabel('Name').fill(uiOrganisationName);
          await ownerPage.getByRole('button', { name: 'Save' }).click();
          await expect(ownerPage).toHaveURL(/\/organisations\/[0-9a-f-]+$/);
          browserOrganisationId = new URL(ownerPage.url()).pathname.split('/').pop() as string;
          browserOrganisationOwner = ownerContext;
          await expect(
            ownerPage.getByRole('heading', { name: uiOrganisationName }).first(),
          ).toBeVisible();
        });

        let emailAcceptedInviteId = '';
        let sharedLink = '';
        await test.step('sends email invitations and displays a shared QR link', async () => {
          await navigateUi(ownerPage, `/organisations/${browserOrganisationId}/invite`);
          await ownerPage.getByRole('button', { name: 'Invite', exact: true }).click();

          const modal = ownerPage.getByRole('dialog');
          await expect(modal).toBeVisible();
          await expect(modal.locator('svg').first()).toBeVisible();
          sharedLink = await modal.locator('input[readonly]').inputValue();
          expect(sharedLink).toContain('/organisations/join?token=');

          await modal.getByLabel('Email').fill(uiEmails.emailRejected);
          await modal.getByRole('button', { name: 'Send' }).click();
          await expect(modal).not.toBeVisible();
          await expect(ownerPage.getByText(uiEmails.emailRejected, { exact: true })).toBeVisible();

          await ownerPage.getByRole('button', { name: 'Invite', exact: true }).click();
          await modal.getByLabel('Email').fill(uiEmails.emailAccepted);
          await modal.getByRole('button', { name: 'Send' }).click();
          await expect(ownerPage.getByText(uiEmails.emailAccepted, { exact: true })).toBeVisible();

          const invitesResponse = await ownerContext.request.get(
            `/api/organisation/${browserOrganisationId}/invite`,
          );
          const invites = await invitesResponse.json();
          emailAcceptedInviteId = invites.items.find(
            (invite: { email: string }) => invite.email === uiEmails.emailAccepted,
          ).id;
        });

        await test.step('recipient accepts the special email invitation link', async () => {
          const token = await generateEmailInviteToken(emailAcceptedInviteId);
          await navigateUi(emailAcceptedPage, `/user/join?token=${encodeURIComponent(token)}`);
          await expect(
            emailAcceptedPage.getByRole('heading', { name: uiOrganisationName }),
          ).toBeVisible();
          await emailAcceptedPage.getByRole('button', { name: 'Accept Invitation' }).click();
          await expect(emailAcceptedPage).toHaveURL('/user');
          await expect(emailAcceptedPage.getByLabel('Email')).toHaveValue(uiEmails.emailAccepted);
        });

        await test.step('recipient rejects an invitation from their organisation list', async () => {
          await navigateUi(emailRejectedPage, '/user/organisations');
          await expect(
            emailRejectedPage.getByText(uiOrganisationName, { exact: true }),
          ).toBeVisible();
          await emailRejectedPage
            .getByRole('button', { name: `Reject Invitation: ${uiOrganisationName}` })
            .click();
          await expect(
            emailRejectedPage.getByText(uiOrganisationName, { exact: true }),
          ).toHaveCount(0);
        });

        await test.step('shared-link users submit join requests from the frontend', async () => {
          await Promise.all([
            (async () => {
              await navigateUi(linkAcceptedPage, sharedLink);
              await expect(
                linkAcceptedPage.getByText(uiOrganisationName, { exact: true }),
              ).toBeVisible();
              await linkAcceptedPage.getByRole('button', { name: 'Send Join Request' }).click();
              await expect(linkAcceptedPage).toHaveURL('/user');
            })(),
            (async () => {
              await navigateUi(linkRejectedPage, sharedLink);
              await expect(
                linkRejectedPage.getByText(uiOrganisationName, { exact: true }),
              ).toBeVisible();
              await linkRejectedPage.getByRole('button', { name: 'Send Join Request' }).click();
              await expect(linkRejectedPage).toHaveURL('/user');
            })(),
          ]);
        });

        await test.step('owner accepts or rejects visible join requests', async () => {
          await navigateUi(ownerPage, `/organisations/${browserOrganisationId}/invite`);

          await ownerPage
            .getByRole('button', { name: 'Accept Invitation: UI Link Accepted' })
            .click();
          await ownerPage
            .getByRole('button', { name: 'Reject Invitation: UI Link Rejected' })
            .click();

          await expect(ownerPage.getByText('UI Link Accepted', { exact: true })).toHaveCount(0);
          await expect(ownerPage.getByText('UI Link Rejected', { exact: true })).toHaveCount(0);

          await navigateUi(ownerPage, `/organisations/${browserOrganisationId}/member`);
          await expect(ownerPage.getByText('UI Link Accepted', { exact: true })).toBeVisible();
          await expect(ownerPage.getByText('UI Link Rejected', { exact: true })).toHaveCount(0);
          await expect(ownerPage.getByText('UI Email Accepted', { exact: true })).toBeVisible();
          await expect(ownerPage.getByText('UI Email Rejected', { exact: true })).toHaveCount(0);
        });
      });
    });

    let rejectedEmailInviteId = '';
    await test.step('an email invite can be rejected by its recipient', async () => {
      const inviteResponse = await owner.post(`/api/organisation/${organisationId}/invite`, {
        data: { email: emails.emailRejected },
      });
      expect(inviteResponse.status()).toBe(200);
      rejectedEmailInviteId = (await inviteResponse.json()).id;

      const pendingInvites = await emailRejected.get('/api/user/invites');
      expect(await pendingInvites.json()).toEqual([
        {
          id: rejectedEmailInviteId,
          organisation: {
            id: organisationId,
            name: organisationName,
            image: null,
          },
        },
      ]);

      const rejection = await emailRejected.post('/api/user/invites/reject', {
        data: { inviteId: rejectedEmailInviteId },
      });
      expect(rejection.status()).toBe(200);
      expect(
        await emailRejected.get('/api/user/invites').then(response => response.json()),
      ).toEqual([]);

      const members = await owner.get(`/api/organisation/${organisationId}/member`);
      expect(
        (await members.json()).items.map(
          (member: { user: { email: string } }) => member.user.email,
        ),
      ).not.toContain(emails.emailRejected);
    });

    await test.step('the special link from an email invite can be accepted', async () => {
      const inviteResponse = await owner.post(`/api/organisation/${organisationId}/invite`, {
        data: { email: emails.emailAccepted },
      });
      const inviteId = (await inviteResponse.json()).id;
      const token = await generateEmailInviteToken(inviteId);

      const invitation = await emailAccepted.get('/api/organisation/join', {
        params: { token },
      });
      expect(invitation.status()).toBe(200);
      expect(await invitation.json()).toMatchObject({
        email: emails.emailAccepted,
        organisation: { name: organisationName },
      });

      const acceptance = await emailAccepted.post('/api/organisation/join/accept', {
        params: { token },
      });
      expect(acceptance.status()).toBe(200);

      const currentUser = await emailAccepted.get('/api/user/current');
      expect(await currentUser.json()).toMatchObject({
        organisations: [
          {
            id: organisationId,
            member: { role: 'member' },
          },
        ],
      });

      expect(
        (
          await emailAccepted.get('/api/organisation/join', {
            params: { token },
          })
        ).status(),
      ).toBe(403);
    });

    let sharedInviteLink!: URL;
    await test.step('an owner generates a reusable QR invite link', async () => {
      const response = await owner.get(`/api/organisation/${organisationId}/invite-link`);
      expect(response.status()).toBe(200);

      sharedInviteLink = new URL(await response.text());
      expect(sharedInviteLink.pathname).toBe('/organisations/join');
      expect(sharedInviteLink.searchParams.get('token')).toBeTruthy();
    });

    let rejectedRequestId: string;
    await test.step('a join request made through the shared link can be rejected', async () => {
      const token = sharedInviteLink.searchParams.get('token') as string;
      const invitation = await linkRejected.get('/api/organisation/join-request', {
        params: { token },
      });
      expect(await invitation.json()).toMatchObject({
        organisation: { id: organisationId, name: organisationName },
        isMember: false,
        requested: false,
      });

      const requestResponse = await linkRejected.post('/api/organisation/join-request', {
        data: { token, message: 'Please let me join' },
      });
      expect(requestResponse.status()).toBe(200);
      rejectedRequestId = (await requestResponse.json()).id;

      const rejection = await owner.post(
        `/api/organisation/${organisationId}/join-request/${rejectedRequestId}/reject`,
      );
      expect(rejection.status()).toBe(200);
      expect(await rejection.json()).toMatchObject({ status: 'rejected' });

      const membershipState = await linkRejected
        .get('/api/organisation/join-request', {
          params: { token },
        })
        .then(response => response.json());
      expect(membershipState.isMember).toBe(false);
    });

    await test.step('another join request through the same link can be accepted', async () => {
      const token = sharedInviteLink.searchParams.get('token') as string;
      const requestResponse = await linkAccepted.post('/api/organisation/join-request', {
        data: { token, message: 'I would like to collaborate' },
      });
      expect(requestResponse.status()).toBe(200);
      const requestId = (await requestResponse.json()).id;

      const pendingRequests = await owner.get(`/api/organisation/${organisationId}/join-request`, {
        params: { status: 'pending' },
      });
      expect(await pendingRequests.json()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: requestId,
            user: expect.objectContaining({ email: emails.linkAccepted }),
            status: 'pending',
          }),
        ]),
      );

      const acceptance = await owner.post(
        `/api/organisation/${organisationId}/join-request/${requestId}/accept`,
      );
      expect(acceptance.status()).toBe(200);
      expect(await acceptance.json()).toMatchObject({
        member: { userId: expect.any(String), role: 'member' },
        request: { status: 'accepted' },
      });

      const members = await owner.get(`/api/organisation/${organisationId}/member`);
      expect((await members.json()).items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            role: 'owner',
            user: expect.objectContaining({ email: emails.owner }),
          }),
          expect.objectContaining({
            role: 'member',
            user: expect.objectContaining({ email: emails.emailAccepted }),
          }),
          expect.objectContaining({
            role: 'member',
            user: expect.objectContaining({ email: emails.linkAccepted }),
          }),
        ]),
      );
    });
  });
});
