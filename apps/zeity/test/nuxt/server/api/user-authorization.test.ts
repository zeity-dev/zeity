import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { createError, type RequestEvent } from 'nuxt/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  userBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  useDrizzle: vi.fn<() => unknown>(),
  refreshSession: vi.fn<(...args: unknown[]) => unknown>(),
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
  hashUserPassword: vi.fn<(...args: unknown[]) => unknown>(),
  verifyUserPassword: vi.fn<(...args: unknown[]) => unknown>(),
}));
vi.mock('#server/utils/organisation-permission', () => ({
  userIdBelongsToOrganisation: mocks.userBelongs,
}));
vi.mock('#server/utils/user-session', () => ({
  refreshUserSession: mocks.refreshSession,
}));
vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return { ...original, useDrizzle: mocks.useDrizzle };
});

import getCurrent from '../../../../server/api/user/current.get';
import patchCurrent from '../../../../server/api/user/current.patch';
import deleteCurrent from '../../../../server/api/user/current.delete';
import uploadImage from '../../../../server/api/user/image.post';
import deleteProvider from '../../../../server/api/user/provider/[providerId].delete';
import getSettings from '../../../../server/api/user/settings/index.get';
import patchSettings from '../../../../server/api/user/settings/[orgId].patch';
import listInvites from '../../../../server/api/user/invites/index.get';
import acceptInvite from '../../../../server/api/user/invites/accept.post';
import rejectInvite from '../../../../server/api/user/invites/reject.post';
import resendVerification from '../../../../server/api/user/resend-verification.post';
import verify from '../../../../server/api/user/verify.post';
import setPassword from '../../../../server/api/user/set-password.post';

type Handler = (event: RequestEvent) => unknown;
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
interface EndpointCase {
  name: string;
  handler: Handler;
  method: Method;
  params?: Record<string, string>;
  body?: unknown;
}

const ids = {
  orgId: '10000000-0000-4000-8000-000000000001',
  providerId: 'a1000000-0000-4000-8000-000000000001',
  inviteId: '90000000-0000-4000-8000-000000000001',
};

const endpoints: EndpointCase[] = [
  { name: 'current user detail', handler: getCurrent, method: 'GET' },
  {
    name: 'current user update',
    handler: patchCurrent,
    method: 'PATCH',
    body: { name: 'Updated user' },
  },
  { name: 'current user removal', handler: deleteCurrent, method: 'DELETE' },
  { name: 'user image upload', handler: uploadImage, method: 'POST' },
  {
    name: 'provider removal',
    handler: deleteProvider,
    method: 'DELETE',
    params: { providerId: ids.providerId },
  },
  { name: 'user settings list', handler: getSettings, method: 'GET' },
  {
    name: 'organisation settings update',
    handler: patchSettings,
    method: 'PATCH',
    params: { orgId: ids.orgId },
    body: { locale: 'de' },
  },
  { name: 'invite list', handler: listInvites, method: 'GET' },
  {
    name: 'invite acceptance',
    handler: acceptInvite,
    method: 'POST',
    body: { inviteId: ids.inviteId },
  },
  {
    name: 'invite rejection',
    handler: rejectInvite,
    method: 'POST',
    body: { inviteId: ids.inviteId },
  },
  { name: 'verification resend', handler: resendVerification, method: 'POST' },
  {
    name: 'password update',
    handler: setPassword,
    method: 'POST',
    body: { newPassword: 'StrongPassword123!', currentPassword: 'OldPassword123!' },
  },
  {
    name: 'verification',
    handler: verify,
    method: 'POST',
    body: { code: '123456' },
  },
];

const registered = endpoints.map((testCase, index) => {
  const path = `/api/runtime-user/${index}`;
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

describe('user authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockRejectedValue(
      createError({ status: 401, message: 'Unauthorized' }),
    );
    mocks.userBelongs.mockResolvedValue(true);
    mocks.useDrizzle.mockImplementation(() => {
      throw new Error('database access after failed authorization');
    });
  });

  it.each(endpoints.map(endpoint => endpoint.name))(
    '%s rejects an unauthenticated request',
    async name => {
      const endpoint = registered.find(candidate => candidate.name === name)!;
      await expect(
        $fetch(endpoint.path, {
          method: endpoint.method,
          body: endpoint.body,
        }),
      ).rejects.toMatchObject({ statusCode: 401 });
      expect(mocks.useDrizzle).not.toHaveBeenCalled();
    },
  );

  it('rejects organisation settings for a user outside the organisation', async () => {
    mocks.requireUser.mockResolvedValue({
      user: { id: 'user-a', email: 'user-a@example.com' },
    });
    mocks.userBelongs.mockResolvedValue(false);
    const endpoint = registered.find(candidate => candidate.name === 'organisation settings update')!;

    await expect(
      $fetch(endpoint.path, {
        method: 'PATCH',
        body: { locale: 'de' },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.useDrizzle).not.toHaveBeenCalled();
  });

  it.each([
    ['invite acceptance', acceptInvite],
    ['invite rejection', rejectInvite],
  ] as const)('%s rejects an invite addressed to another email', async (name) => {
    mocks.requireUser.mockResolvedValue({
      user: { id: 'user-a', email: 'user-a@example.com' },
    });
    const transaction = vi.fn<() => unknown>();
    mocks.useDrizzle.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: ids.inviteId,
                  email: 'other@example.com',
                  organisationId: ids.orgId,
                },
              ]),
          }),
        }),
      }),
      transaction,
    });
    const endpoint = registered.find(candidate => candidate.name === name)!;

    await expect(
      $fetch(endpoint.path, {
        method: 'POST',
        body: { inviteId: ids.inviteId },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('hides another user provider account', async () => {
    mocks.requireUser.mockResolvedValue({
      user: { id: 'user-a', email: 'user-a@example.com' },
    });
    mocks.useDrizzle.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([]),
          }),
        }),
      }),
    });
    const endpoint = registered.find(candidate => candidate.name === 'provider removal')!;

    await expect(
      $fetch(endpoint.path, {
        method: 'DELETE',
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
