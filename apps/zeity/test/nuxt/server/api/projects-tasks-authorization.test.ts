import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { createError } from 'nuxt/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  requireOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  canUpdateOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  belongsToOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  findProjectById: vi.fn<(...args: unknown[]) => unknown>(),
  doesProjectBelong: vi.fn<(...args: unknown[]) => unknown>(),
  insert: vi.fn<(...args: unknown[]) => unknown>(),
  requestBody: undefined as unknown,
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));

vi.mock('#server/utils/organisation-session', () => ({
  requireOrganisationSession: mocks.requireOrganisation,
}));

vi.mock('~~/server/utils/organisation-permission', () => ({
  canUserUpdateOrganisationByOrgId: mocks.canUpdateOrganisation,
  userIdBelongsToOrganisation: mocks.belongsToOrganisation,
}));

vi.mock('~~/server/utils/project', () => ({
  findProjectById: mocks.findProjectById,
  doesProjectsBelongsToOrganisation: mocks.doesProjectBelong,
}));

vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return {
    ...original,
    useDrizzle: () => ({
      insert: mocks.insert,
    }),
  };
});

import getProject from '../../../../server/api/projects/[id].get';
import createTask from '../../../../server/api/tasks/index.post';

const runtimeProjectId = '50000000-0000-4000-8000-000000000001';
const unregisterGetProject = registerEndpoint('/api/runtime-projects/detail', {
  handler: event => {
    event.context.params = { id: runtimeProjectId };
    return getProject(event);
  },
  method: 'GET',
});
const unregisterCreateTask = registerEndpoint('/api/runtime-tasks', {
  handler: event => {
    Object.defineProperty(event, 'req', {
      value: new Request('http://localhost/api/runtime-tasks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(mocks.requestBody),
      }),
      configurable: true,
    });
    return createTask(event);
  },
  method: 'POST',
});

afterAll(() => {
  unregisterGetProject();
  unregisterCreateTask();
});

describe('project and task authorization', () => {
  const orgA = '10000000-0000-4000-8000-000000000001';
  const projectB = '50000000-0000-4000-8000-000000000002';

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.requireOrganisation.mockResolvedValue({ value: orgA });
    mocks.belongsToOrganisation.mockResolvedValue(true);
    mocks.canUpdateOrganisation.mockResolvedValue(true);
    mocks.doesProjectBelong.mockResolvedValue(true);
  });

  it('rejects a missing authenticated session', async () => {
    mocks.requireUser.mockRejectedValue(createError({ status: 401, message: 'Unauthorized' }));

    await expect($fetch('/api/runtime-projects/detail')).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(mocks.findProjectById).not.toHaveBeenCalled();
  });

  it('hides a project from another organisation', async () => {
    mocks.findProjectById.mockResolvedValue({
      id: projectB,
      organisationId: '20000000-0000-4000-8000-000000000002',
    });

    await expect($fetch('/api/runtime-projects/detail')).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(mocks.belongsToOrganisation).not.toHaveBeenCalled();
  });

  it('does not let a member create tasks', async () => {
    mocks.canUpdateOrganisation.mockResolvedValue(false);
    mocks.requestBody = {
      name: 'Forbidden task',
      start: new Date().toISOString(),
      recurrenceFrequency: 'once',
    };

    await expect(
      $fetch('/api/runtime-tasks', {
        method: 'POST',
        body: {
          name: 'Forbidden task',
          start: new Date().toISOString(),
          recurrenceFrequency: 'once',
        },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it('does not create a task with a foreign project', async () => {
    mocks.doesProjectBelong.mockResolvedValue(false);
    mocks.requestBody = {
      name: 'Foreign project task',
      start: new Date().toISOString(),
      recurrenceFrequency: 'once',
      projectId: projectB,
    };

    await expect(
      $fetch('/api/runtime-tasks', {
        method: 'POST',
        body: {
          name: 'Foreign project task',
          start: new Date().toISOString(),
          recurrenceFrequency: 'once',
          projectId: projectB,
        },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
