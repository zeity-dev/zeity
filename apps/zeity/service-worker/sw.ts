/// <reference lib="WebWorker" />
/// <reference types="vite/client" />

import { CacheableResponsePlugin } from '@vite-pwa/workbox-swkit/cacheable-response';
import { clientsClaim } from '@vite-pwa/workbox-swkit/core';
import { ExpirationPlugin } from '@vite-pwa/workbox-swkit/expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from '@vite-pwa/workbox-swkit/precaching';
import { NavigationRoute, registerRoute } from '@vite-pwa/workbox-swkit/routing';
import { NetworkFirst } from '@vite-pwa/workbox-swkit/strategies';

declare let self: ServiceWorkerGlobalScope;

// self.__WB_MANIFEST is the default injection point
precacheAndRoute(self['__WB_MANIFEST'], {
  ignoreURLParametersMatching: [/.*/],
});

// clean old assets
cleanupOutdatedCaches();

let allowlist: RegExp[] | undefined;
let denylist: RegExp[] | undefined;
// in dev mode, we disable precaching to avoid caching issues
if (import.meta.env.DEV && !import.meta.env.TEST) {
  allowlist = [/^\/$/];
}

if (import.meta.env.PROD || import.meta.env.TEST) {
  const api = /^\/api\//;
  denylist = [api, /^\/auth\/.+/];

  const strategy = new NetworkFirst({
    cacheName: 'ssr-pages-caches',
    matchOptions: {
      ignoreVary: true,
      ignoreSearch: true,
    },
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      // we only need a few entries
      new ExpirationPlugin({ maxEntries: 100 }),
      {
        cachedResponseWillBeUsed: async params => {
          // When handlerDidError is invoked, then we can prevent redirecting if there is an entry in the cache.
          // To check the behavior, navigate to a product page, then disable the network and refresh the page.
          params.state ??= {};
          params.state.noRedirect = params.cachedResponse;
          console.log(
            `[SW] cachedResponseWillBeUsed ${params.request.url}, ${params.state ? JSON.stringify(params.state) : ''}`,
          );
        },
        // This callback will be called when the fetch call fails.
        // Beware of the logic, will be also invoked if the server is down.
        handlerDidError: async ({ request, state, error }) => {
          if (state?.noRedirect) return state.noRedirect;

          console.log(`[SW] handlerDidError ${request.url}, ${state ? JSON.stringify(state) : ''}`);
          return request.destination === 'document' &&
            error &&
            'name' in error &&
            error.name === 'no-response'
            ? Response.redirect('/offline', 302)
            : undefined;
        },
      },
    ],
  });
  registerRoute(({ sameOrigin, request }) => {
    const url = new URL(request.url, self.origin);
    const allowedPages = [
      /^\/time/,
      /^\/projects/,
      /^\/settings/,
      /^\/about/,
      /^\/organisations/,
      /^\/user/,
      /^\/auth$/,
    ];
    const result =
      sameOrigin &&
      ((request.destination === 'document' && allowedPages.some(path => path.test(url.pathname))) ||
        api.test(url.pathname));

    console.log(`[SW] ${result ? 'Allow' : 'Deny'} ${url.pathname}`);

    return result;
  }, strategy);
}

// register prerendered app shell for navigation requests
registerRoute(new NavigationRoute(createHandlerBoundToURL('/'), { allowlist, denylist }));

self.skipWaiting();
clientsClaim();
