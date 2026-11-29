import { expect, test } from '@nuxt/test-utils/playwright';

test.describe('PWA offline support', () => {
  test('reloads the about page while the browser is offline', async ({ page, context, goto }) => {
    await goto('/about', { waitUntil: 'hydration' });

    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) {
        throw new Error('Service workers are not supported');
      }

      await navigator.serviceWorker.ready;
    });

    await expect
      .poll(() =>
        page.evaluate(async () => {
          if (navigator.serviceWorker.controller) {
            return true;
          }

          await navigator.serviceWorker.startMessages();
          return Boolean(navigator.serviceWorker.controller);
        }),
      )
      .toBe(true);

    const controlledResponse = await page.goto(`/about?cache-warmup=${Date.now()}`, {
      waitUntil: 'domcontentloaded',
    });
    expect(controlledResponse?.ok()).toBe(true);
    await page.goto('/about', { waitUntil: 'domcontentloaded' });

    expect(
      await page.evaluate(async () => {
        const cacheNames = await caches.keys();
        const entries = await Promise.all(
          cacheNames.map(async name => {
            const cache = await caches.open(name);
            return [name, (await cache.keys()).map(request => request.url)] as const;
          }),
        );
        return entries;
      }),
    ).toContainEqual([
      expect.stringMatching(/ssr-pages-caches/),
      expect.arrayContaining([page.url()]),
    ]);

    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });

      await expect(page).toHaveURL(/\/about(?:\?.*)?$/);
      await expect(page.getByText('zeity', { exact: true }).first()).toBeVisible();
      await expect(
        page.getByText(/Zeity is a productivity app|Zeity ist eine Produktivitäts-App/i).first(),
      ).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
});
