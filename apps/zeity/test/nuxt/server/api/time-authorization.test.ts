import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  requireOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  getMember: vi.fn<(...args: unknown[]) => unknown>(),
  findTime: vi.fn<(...args: unknown[]) => unknown>(),
  projectBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  taskBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  update: vi.fn<(...args: unknown[]) => unknown>(),
  updateSet: vi.fn<(...args: unknown[]) => unknown>(),
  requestBody: undefined as unknown,
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));

vi.mock('#server/utils/organisation-session', () => ({
  requireOrganisationSession: mocks.requireOrganisation,
}));

vi.mock('#server/utils/organisation', () => ({
  getOrganisationMemberByUserId: mocks.getMember,
}));

vi.mock('~~/server/utils/project', () => ({
  doesProjectsBelongsToOrganisation: mocks.projectBelongs,
}));

vi.mock('~~/server/utils/task', () => ({
  doesTasksBelongToOrganisation: mocks.taskBelongs,
}));

vi.mock('~~/server/utils/time', () => ({
  findTimeById: mocks.findTime,
}));

vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return {
    ...original,
    useDrizzle: () => ({
      update: mocks.update.mockImplementation(() => ({
        set: mocks.updateSet,
      })),
    }),
  };
});

import getTime from '../../../../server/api/times/[id].get';
import patchTime from '../../../../server/api/times/[id].patch';
import deleteTime from '../../../../server/api/times/[id].delete';

const unregisterPatchTime = registerEndpoint('/api/runtime-times/detail', {
  handler: event => {
    event.context.params = { id: '80000000-0000-4000-8000-000000000001' };
    Object.defineProperty(event, 'req', {
      value: new Request('http://localhost/api/runtime-times/detail', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(mocks.requestBody),
      }),
      configurable: true,
    });
    return patchTime(event);
  },
  method: 'PATCH',
});

const unregisterGetTime = registerEndpoint('/api/runtime-times/read', {
  handler: event => {
    event.context.params = { id: '80000000-0000-4000-8000-000000000001' };
    return getTime(event);
  },
  method: 'GET',
});
const unregisterDeleteTime = registerEndpoint('/api/runtime-times/remove', {
  handler: event => {
    event.context.params = { id: '80000000-0000-4000-8000-000000000001' };
    return deleteTime(event);
  },
  method: 'DELETE',
});

afterAll(() => {
  unregisterPatchTime();
  unregisterGetTime();
  unregisterDeleteTime();
});

describe('time authorization', () => {
  const orgA = '10000000-0000-4000-8000-000000000001';
  const memberA = '40000000-0000-4000-8000-000000000001';
  const timeA = '80000000-0000-4000-8000-000000000001';
  const projectB = '50000000-0000-4000-8000-000000000002';
  const taskB = '70000000-0000-4000-8000-000000000002';

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.requireOrganisation.mockResolvedValue({ value: orgA });
    mocks.getMember.mockResolvedValue({ id: memberA });
    mocks.findTime.mockResolvedValue({
      id: timeA,
      organisationId: orgA,
      organisationMemberId: memberA,
    });
    mocks.projectBelongs.mockResolvedValue(true);
    mocks.taskBelongs.mockResolvedValue(true);
  });

  it('rejects updating another member time before the database write', async () => {
    mocks.requestBody = { duration: 10 };
    mocks.findTime.mockResolvedValue({
      id: timeA,
      organisationId: orgA,
      organisationMemberId: 'member-b',
    });

    await expect(
      $fetch('/api/runtime-times/detail', {
        method: 'PATCH',
        body: { duration: 10 },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([
    ['GET', '/api/runtime-times/read'],
    ['DELETE', '/api/runtime-times/remove'],
  ] as const)('rejects %s access to another member time', async (method, path) => {
    mocks.findTime.mockResolvedValue({
      id: timeA,
      organisationId: orgA,
      organisationMemberId: 'member-b',
    });

    await expect($fetch(path, { method })).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([
    ['projectId', projectB, mocks.projectBelongs],
    ['taskId', taskB, mocks.taskBelongs],
  ])('rejects a foreign %s reference', async (field, value, belongs) => {
    belongs.mockResolvedValue(false);
    mocks.requestBody = { [field]: value };

    await expect(
      $fetch('/api/runtime-times/detail', {
        method: 'PATCH',
        body: { [field]: value },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('rejects a selected organisation without membership', async () => {
    mocks.requestBody = { duration: 10 };
    mocks.getMember.mockResolvedValue(undefined);

    await expect(
      $fetch('/api/runtime-times/detail', {
        method: 'PATCH',
        body: { duration: 10 },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
