import { randomUUID } from 'node:crypto';
import {
  request as playwrightRequest,
  type APIRequestContext,
} from '@playwright/test';
import { expect, test } from '@nuxt/test-utils/playwright';

const password = 'MailDeliveryE2ETests123!';
const mailDevUrl = process.env.MAILDEV_URL ?? 'http://localhost:1080';
const appName = process.env.ZEITY_PUBLIC_APP_NAME ?? 'zeity';

type MailDevMessage = {
  id: string;
  subject: string;
  html: string;
  text: string;
  to: Array<{ address: string }>;
  attachments: Array<{
    contentType: string;
    contentDisposition: string;
    contentId: string;
  }> | null;
};

async function waitForEmail(
  mailDev: APIRequestContext,
  email: string,
  subject: string,
): Promise<MailDevMessage> {
  let match: MailDevMessage | undefined;

  await expect
    .poll(
      async () => {
        const response = await mailDev.get('/email');
        expect(response.ok()).toBe(true);
        const messages = (await response.json()) as MailDevMessage[];
        match = messages.find(
          message =>
            message.subject === subject &&
            message.to.some(recipient => recipient.address === email),
        );
        return match !== undefined;
      },
      { timeout: 15_000, intervals: [250, 500, 1_000] },
    )
    .toBe(true);

  return match!;
}

async function registerUser(context: APIRequestContext, name: string, email: string) {
  const response = await context.post('/api/auth/register', {
    data: { name, email, password },
  });
  expect(response.status()).toBe(201);
}

test('sends account emails and localizes the welcome message from the request locale', async ({
  request,
}) => {
  const baseURL = new URL((await request.get('/')).url()).origin;
  const runId = randomUUID();
  const email = `mail-account-${runId}@example.com`;
  const name = 'Mail E2E User';
  const context = await playwrightRequest.newContext({ baseURL });
  const mailDev = await playwrightRequest.newContext({ baseURL: mailDevUrl });
  let userRegistered = false;

  try {
    await context.addCookies([{ name: 'zeity_lang', value: 'de', url: baseURL }]);

    const registration = await context.post('/api/auth/register', {
      data: { name, email, password },
    });
    expect(registration.status()).toBe(201);
    userRegistered = true;

    const welcome = await waitForEmail(mailDev, email, `Willkommen bei ${appName}`);
    expect(welcome.html).toContain('lang="de"');
    expect(welcome.html).toContain(`Hallo, ${name}!`);
    expect(welcome.html).toContain(`Ihr ${appName}-Konto ist startklar.`);
    expect(welcome.html).toContain(`Vielen Dank für Ihre Registrierung bei ${appName}.`);
    expect(welcome.html).toContain('cid:zeity-logo');
    expect(welcome.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          contentType: 'image/png',
          contentDisposition: 'inline',
          contentId: 'zeity-logo',
        }),
      ]),
    );
    const sourceResponse = await mailDev.get(`/email/${welcome.id}/source`);
    expect(sourceResponse.ok()).toBe(true);
    expect(await sourceResponse.text()).toContain('Content-ID: <zeity-logo>');

    const verification = await context.post('/api/user/resend-verification');
    expect(verification.status()).toBe(204);
    const verificationMail = await waitForEmail(mailDev, email, 'E-Mail-Adresse bestätigen');
    expect(verificationMail.text).toContain('Bitte bestätigen Sie Ihre E-Mail-Adresse');

    const resetRequest = await context.post('/api/auth/forgot-password', {
      data: { email },
    });
    expect(resetRequest.status()).toBe(201);
    const resetMail = await waitForEmail(
      mailDev,
      email,
      'Anfrage zum Zurücksetzen des Passworts',
    );
    const resetCode = resetMail.html.match(/\/auth\/reset-password\?token=([a-f0-9]+)/)?.[1];
    expect(resetCode).toBeTruthy();

    const reset = await context.post('/api/auth/reset-password', {
      data: { code: resetCode, password: 'MailDeliveryE2EUpdated123!' },
    });
    expect(reset.status()).toBe(201);
    const confirmation = await waitForEmail(
      mailDev,
      email,
      'Ihr Passwort wurde zurückgesetzt',
    );
    expect(confirmation.text).toContain(email);
  } finally {
    try {
      if (userRegistered) {
        const deletion = await context.delete('/api/user/current');
        expect(deletion.status()).toBe(204);
      }
    } finally {
      await Promise.all([context.dispose(), mailDev.dispose()]);
    }
  }
});

test('sends organisation invitation and join-request emails through SMTP', async ({ request }) => {
  const baseURL = new URL((await request.get('/')).url()).origin;
  const runId = randomUUID();
  const organisationName = `ÄÜÖ & äüö 🚀 ${runId}`;
  const ownerEmail = `mail-owner-${runId}@example.com`;
  const requesterEmail = `mail-requester-${runId}@example.com`;
  const inviteeEmail = `mail-invitee-${runId}@example.com`;
  const requesterName = 'Jörg O’Connor <Reviewer>';
  const requesterMessage = 'Grüße – „Zusammenarbeit & Zeiten“ <3';
  const owner = await playwrightRequest.newContext({ baseURL });
  const requester = await playwrightRequest.newContext({ baseURL });
  const mailDev = await playwrightRequest.newContext({ baseURL: mailDevUrl });
  let ownerRegistered = false;
  let requesterRegistered = false;
  let organisationId = '';

  try {
    await registerUser(owner, 'Mail E2E Owner', ownerEmail);
    ownerRegistered = true;

    const organisationResponse = await owner.post('/api/organisation', {
      data: { name: organisationName },
    });
    expect(organisationResponse.status()).toBe(200);
    organisationId = (await organisationResponse.json()).id;

    const invitation = await owner.post(`/api/organisation/${organisationId}/invite`, {
      data: { email: inviteeEmail },
    });
    expect(invitation.status()).toBe(200);
    const invitationMail = await waitForEmail(
      mailDev,
      inviteeEmail,
      `Invitation to join ${organisationName}`,
    );
    expect(invitationMail.text.replace(/\s+/g, ' ')).toContain(
      `You have been invited to join ${organisationName}.`,
    );

    await registerUser(requester, requesterName, requesterEmail);
    requesterRegistered = true;

    const inviteLink = await owner.get(`/api/organisation/${organisationId}/invite-link`);
    expect(inviteLink.status()).toBe(200);
    const token = new URL(await inviteLink.text()).searchParams.get('token');
    expect(token).toBeTruthy();

    const joinRequest = await requester.post('/api/organisation/join-request', {
      data: { token, message: requesterMessage },
    });
    expect(joinRequest.status()).toBe(200);

    const joinRequestMail = await waitForEmail(
      mailDev,
      ownerEmail,
      `New join request for ${organisationName}`,
    );
    expect(joinRequestMail.text.replace(/\s+/g, ' ')).toContain(
      `${requesterName} has requested to join ${organisationName}`,
    );
    expect(joinRequestMail.text).toContain(requesterMessage);
    expect(joinRequestMail.html).toContain('Jörg O’Connor &lt;Reviewer&gt;');
    expect(joinRequestMail.html).toContain('Grüße – „Zusammenarbeit &amp; Zeiten“ &lt;3');
  } finally {
    try {
      if (organisationId) {
        const deletion = await owner.delete(`/api/organisation/${organisationId}`);
        expect(deletion.status()).toBe(204);
      }
      if (requesterRegistered) {
        const deletion = await requester.delete('/api/user/current');
        expect(deletion.status()).toBe(204);
      }
      if (ownerRegistered) {
        const deletion = await owner.delete('/api/user/current');
        expect(deletion.status()).toBe(204);
      }
    } finally {
      await Promise.all([owner.dispose(), requester.dispose(), mailDev.dispose()]);
    }
  }
});
