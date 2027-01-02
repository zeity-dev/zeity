import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '@nuxt/test-utils/playwright';

const password = 'RegistrationVerificationTests123!';

interface MailDevMessage {
  to: Array<{ address: string }>;
  text?: string;
}

async function findVerificationCode(recipient: string, request: APIRequestContext) {
  const response = await request.get('http://127.0.0.1:1080/email');
  expect(response.ok()).toBeTruthy();

  const messages = (await response.json()) as MailDevMessage[];
  const email = messages.find(message =>
    message.to.some(address => address.address.toLowerCase() === recipient.toLowerCase()),
  );

  return email?.text?.match(/\b\d{6}\b/)?.[0];
}

test.describe('Authentication', () => {
  test('registers a user and completes email verification', async ({
    page,
    goto,
    context,
    request,
  }) => {
    const email = `verification-${randomUUID()}@example.com`;
    const name = 'Email Verification User';
    let userCreated = false;

    try {
      await goto('/auth?tab=register', { waitUntil: 'hydration' });
      await page.getByTestId('email-input').fill(email);
      await page.getByTestId('name-input').fill(name);
      await page.getByTestId('continue-button').click();
      await page.getByTestId('password-input').fill(password);
      await page.getByTestId('confirm-password-input').fill(password);

      const registrationResponse = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === '/api/auth/register' && response.request().method() === 'POST';
      });
      await page.getByTestId('submit-button').click();
      expect((await registrationResponse).status()).toBe(201);
      userCreated = true;

      await expect(page).toHaveURL(/\/user\/verify$/);

      let verificationCode: string | undefined;
      await expect
        .poll(
          async () => {
            verificationCode = await findVerificationCode(email, request);
            return verificationCode;
          },
          { timeout: 15_000 },
        )
        .toBeDefined();

      if (!verificationCode) {
        throw new Error(`No verification code was delivered to ${email}`);
      }

      const codeInputs = page.locator('input[autocomplete="one-time-code"]');
      await expect(codeInputs).toHaveCount(6);
      await codeInputs.first().pressSequentially(verificationCode);

      const verificationResponse = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === '/api/user/verify' && response.request().method() === 'POST';
      });
      await page.locator('form button[type="submit"]').click();
      expect((await verificationResponse).status()).toBe(202);

      await expect(page).toHaveURL(/\/organisations\/create$/);
      const currentUser = await context.request.get('/api/user/current');
      expect(currentUser.status()).toBe(200);
      expect(await currentUser.json()).toMatchObject({
        user: { email, emailVerified: true },
      });
    } finally {
      if (userCreated) {
        const deletion = await context.request.delete('/api/user/current');
        expect(deletion.status()).toBe(204);
      }
    }
  });

  test.describe('Login Page', () => {
    test('should load login page', async ({ page, goto }) => {
      await goto('/auth', { waitUntil: 'hydration' });

      await expect(page).toHaveURL('/auth');
      await expect(page.getByRole('tab', { name: 'Login' })).toHaveAttribute(
        'data-state',
        'active',
      );
    });

    test('should display login form elements', async ({ page, goto }) => {
      await goto('/auth', { waitUntil: 'hydration' });

      // Check for email input
      await expect(page.locator('input[type="email"]')).toBeVisible();

      await page.getByRole('button', { name: 'Continue' }).click();

      // Check for password input
      await expect(page.locator('input[type="password"], input[name*="password"]')).toBeVisible();

      // Check for submit button
      await expect(page.locator('button[type="submit"]')).toBeVisible();
    });

    test('should show validation error for invalid email', async ({ page, goto }) => {
      await goto('/auth', { waitUntil: 'hydration' });

      // Fill with invalid email
      const emailInput = page.locator('input[type="email"]');
      const emailInputId = await emailInput.getAttribute('id');
      await emailInput.fill('invalid-email');
      await emailInput.blur();

      await expect(page.locator(`#${emailInputId}-error`)).toBeVisible();
      await expect(page.locator(`#${emailInputId}-error`)).toContainText('Invalid email address');
    });

    test('should show validation error for short password', async ({ page, goto }) => {
      await goto('/auth', { waitUntil: 'hydration' });

      // Fill with valid email but short password
      const emailInput = page.locator('input[type="email"]');
      await emailInput.fill('test@example.com');

      await page.getByRole('button', { name: 'Continue' }).click();

      const passwordInput = page.locator('input[type="password"], input[name*="password"]');
      const passwordInputId = await passwordInput.getAttribute('id');
      await passwordInput.fill('1');
      await passwordInput.blur();

      await expect(page.locator(`#${passwordInputId}-error`)).toBeVisible();
      await expect(page.locator(`#${passwordInputId}-error`)).toContainText(
        'Too small: expected string to have >=8 characters',
      );
    });
  });

  test.describe('Navigation', () => {
    test('should keep entered email when navigating to forgot password page', async ({
      page,
      goto,
    }) => {
      await goto('/auth', { waitUntil: 'hydration' });
      await expect(page).toHaveURL('/auth');

      await page.locator('input[type="email"]').fill('test@example.com');

      await page.getByRole('button', { name: 'Continue' }).click();

      const passwordInput = page.locator('input[type="password"], input[name*="password"]');
      const passwordInputId = await passwordInput.getAttribute('id');

      await expect(page.locator(`#${passwordInputId}-hint`)).toBeVisible();

      await page.locator(`#${passwordInputId}-hint a`).click();

      await expect(page).toHaveURL(url => url.pathname === '/auth/forgot-password');

      // Check that email input is still filled with the entered email
      const emailInput = page.locator('input[type="email"]');
      await expect(emailInput).toHaveValue('test@example.com');
    });

    test('should navigate to registration page', async ({ page, goto }) => {
      await goto('/auth', { waitUntil: 'hydration' });
      await expect(page).toHaveURL('/auth');

      await expect(page.getByRole('tab', { name: 'Login' })).toHaveAttribute(
        'data-state',
        'active',
      );

      await page.getByRole('tab', { name: 'Register' }).click();

      await expect(page).toHaveURL('/auth?tab=register');

      await expect(page.getByRole('tab', { name: 'Register' })).toHaveAttribute(
        'data-state',
        'active',
      );
    });

    test('should navigate from registration page to login page', async ({ page, goto }) => {
      await goto('/auth?tab=register', { waitUntil: 'hydration' });

      await expect(page.getByRole('tab', { name: 'Register' })).toHaveAttribute(
        'data-state',
        'active',
      );

      await page.getByRole('tab', { name: 'Login' }).click();

      await expect(page).toHaveURL('/auth?tab=login');

      await expect(page.getByRole('tab', { name: 'Login' })).toHaveAttribute(
        'data-state',
        'active',
      );
    });
  });
});
