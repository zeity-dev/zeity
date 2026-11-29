import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { createError, type RequestEvent } from 'nuxt/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  requireOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  canUpdate: vi.fn<(...args: unknown[]) => unknown>(),
  userBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  projectBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  taskBelongs: vi.fn<(...args: unknown[]) => unknown>(),
  useDrizzle: vi.fn<() => never>(),
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));

vi.mock('#server/utils/organisation-session', () => ({
  requireOrganisationSession: mocks.requireOrganisation,
}));

vi.mock('#server/utils/organisation-permission', () => ({
  canUserUpdateOrganisationByOrgId: mocks.canUpdate,
  userIdBelongsToOrganisation: mocks.userBelongs,
}));

vi.mock('#server/utils/project', () => ({
  doesProjectsBelongsToOrganisation: mocks.projectBelongs,
}));

vi.mock('#server/utils/task', () => ({
  doesTasksBelongToOrganisation: mocks.taskBelongs,
  doesTaskExist: mocks.taskBelongs,
}));

vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return {
    ...original,
    useDrizzle: mocks.useDrizzle,
  };
});

import listProjects from '../../../../server/api/projects/index.get';
import createProject from '../../../../server/api/projects/index.post';
import syncProjects from '../../../../server/api/projects/sync.post';
import getProject from '../../../../server/api/projects/[id].get';
import patchProject from '../../../../server/api/projects/[id].patch';
import deleteProject from '../../../../server/api/projects/[id].delete';
import listTasks from '../../../../server/api/tasks/index.get';
import createTask from '../../../../server/api/tasks/index.post';
import getTask from '../../../../server/api/tasks/[id].get';
import patchTask from '../../../../server/api/tasks/[id].patch';
import deleteTask from '../../../../server/api/tasks/[id].delete';
import listAssignments from '../../../../server/api/tasks/[id]/assignments/index.get';
import createAssignment from '../../../../server/api/tasks/[id]/assignments/index.post';
import deleteAssignment from '../../../../server/api/tasks/[id]/assignments/[memberId].delete';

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
  projectId: '50000000-0000-4000-8000-000000000001',
  taskId: '70000000-0000-4000-8000-000000000001',
  memberId: '40000000-0000-4000-8000-000000000001',
};

const allEndpoints: EndpointCase[] = [
  { name: 'project list', handler: listProjects, method: 'GET' },
  {
    name: 'project creation',
    handler: createProject,
    method: 'POST',
    body: { name: 'Project' },
  },
  {
    name: 'project sync',
    handler: syncProjects,
    method: 'POST',
    body: [{ name: 'Project' }],
  },
  {
    name: 'project detail',
    handler: getProject,
    method: 'GET',
    params: { id: ids.projectId },
  },
  {
    name: 'project update',
    handler: patchProject,
    method: 'PATCH',
    params: { id: ids.projectId },
    body: { name: 'Updated' },
  },
  {
    name: 'project removal',
    handler: deleteProject,
    method: 'DELETE',
    params: { id: ids.projectId },
  },
  { name: 'task list', handler: listTasks, method: 'GET' },
  {
    name: 'task detail',
    handler: getTask,
    method: 'GET',
    params: { id: ids.taskId },
  },
  {
    name: 'assignment list',
    handler: listAssignments,
    method: 'GET',
    params: { id: ids.taskId },
  },
];

const adminEndpoints: EndpointCase[] = [
  {
    name: 'task creation',
    handler: createTask,
    method: 'POST',
    body: {
      name: 'Task',
      start: '2026-01-01T08:00:00.000Z',
      recurrenceFrequency: 'once',
    },
  },
  {
    name: 'task update',
    handler: patchTask,
    method: 'PATCH',
    params: { id: ids.taskId },
    body: { name: 'Updated task' },
  },
  {
    name: 'task removal',
    handler: deleteTask,
    method: 'DELETE',
    params: { id: ids.taskId },
  },
  {
    name: 'assignment creation',
    handler: createAssignment,
    method: 'POST',
    params: { id: ids.taskId },
    body: { organisationMemberId: ids.memberId },
  },
  {
    name: 'assignment removal',
    handler: deleteAssignment,
    method: 'DELETE',
    params: { id: ids.taskId, memberId: ids.memberId },
  },
];

const registered = [...allEndpoints, ...adminEndpoints].map((testCase, index) => {
  const path = `/api/runtime-project-task/${index}`;
  return Object.assign({}, testCase, {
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
  });
});

afterAll(() => registered.forEach(endpoint => endpoint.unregister()));

describe('project and task organisation scope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.requireOrganisation.mockResolvedValue({
      value: '10000000-0000-4000-8000-000000000001',
    });
    mocks.canUpdate.mockResolvedValue(false);
    mocks.userBelongs.mockResolvedValue(true);
    mocks.projectBelongs.mockResolvedValue(true);
    mocks.taskBelongs.mockResolvedValue(true);
    mocks.useDrizzle.mockImplementation(() => {
      throw new Error('database access after failed authorization');
    });
  });

  it.each(allEndpoints.map(endpoint => endpoint.name))(
    '%s rejects a user outside the selected organisation',
    async name => {
      mocks.requireOrganisation.mockRejectedValue(
        createError({ status: 403, message: 'Forbidden' }),
      );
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

  it.each(adminEndpoints.map(endpoint => endpoint.name))(
    '%s rejects a regular organisation member',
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
