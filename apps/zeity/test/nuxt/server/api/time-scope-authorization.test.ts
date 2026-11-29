import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { createError, type RequestEvent } from 'nuxt/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  requireOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  useDrizzle: vi.fn<() => never>(),
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));
vi.mock('#server/utils/organisation-session', () => ({
  requireOrganisationSession: mocks.requireOrganisation,
}));
vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return { ...original, useDrizzle: mocks.useDrizzle };
});

import listTimes from '../../../../server/api/times/index.get';
import createTime from '../../../../server/api/times/index.post';
import syncTimes from '../../../../server/api/times/sync.post';
import getTime from '../../../../server/api/times/[id].get';
import deleteTime from '../../../../server/api/times/[id].delete';

type Handler = (event: RequestEvent) => unknown;
type Method = 'GET' | 'POST' | 'DELETE';
interface EndpointCase {
  name: string;
  handler: Handler;
  method: Method;
  params?: Record<string, string>;
  body?: unknown;
}

const timeId = '80000000-0000-4000-8000-000000000001';
const endpoints: EndpointCase[] = [
  { name: 'time list', handler: listTimes, method: 'GET' },
  {
    name: 'time creation',
    handler: createTime,
    method: 'POST',
    body: { start: '2026-01-01T08:00:00.000Z', duration: 10 },
  },
  {
    name: 'time sync',
    handler: syncTimes,
    method: 'POST',
    body: [{ start: '2026-01-01T08:00:00.000Z', duration: 10 }],
  },
  {
    name: 'time detail',
    handler: getTime,
    method: 'GET',
    params: { id: timeId },
  },
  {
    name: 'time removal',
    handler: deleteTime,
    method: 'DELETE',
    params: { id: timeId },
  },
];

const registered = endpoints.map((testCase, index) => {
  const path = `/api/runtime-time-scope/${index}`;
  return {
    ...testCase,
    path,
    unregister: registerEndpoint(path, {
      method: testCase.method,
      handler: event => {
        event.context.params = testCase.params ?? {};
        Object.defineProperty(event, 'url', {
          value: new URL(`http://localhost${path}`),
          configurable: true,
        });
        if (testCase.body !== undefined) {
          Object.defineProperty(event, 'req', {
            value: new Request(`http://localhost${path}`, {
              method: testCase.method,
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(testCase.body),
            }),
            configurable: true,
          });
        }
        return testCase.handler(event);
      },
    }),
  };
});

afterAll(() => registered.forEach(endpoint => endpoint.unregister()));

describe('time organisation scope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.requireOrganisation.mockRejectedValue(
      createError({ status: 403, message: 'Forbidden' }),
    );
    mocks.useDrizzle.mockImplementation(() => {
      throw new Error('database access after failed authorization');
    });
  });

  it.each(endpoints.map(endpoint => endpoint.name))(
    '%s rejects a user outside the selected organisation',
    async name => {
      const endpoint = registered.find(candidate => candidate.name === name)!;
      await expect(
        $fetch(endpoint.path, {
          method: endpoint.method,
          body: endpoint.body,
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(mocks.useDrizzle).not.toHaveBeenCalled();
    },
  );
});
