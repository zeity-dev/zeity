import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { createError, type RequestEvent } from 'nuxt/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  canRead: vi.fn<(...args: unknown[]) => unknown>(),
  canUpdate: vi.fn<(...args: unknown[]) => unknown>(),
  canDelete: vi.fn<(...args: unknown[]) => unknown>(),
  organisationExists: vi.fn<(...args: unknown[]) => unknown>(),
  useDrizzle: vi.fn<() => never>(),
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));

vi.mock('#server/utils/organisation-permission', () => ({
  canUserReadOrganisationByOrgId: mocks.canRead,
  canUserUpdateOrganisationByOrgId: mocks.canUpdate,
  canUserDeleteOrganisationByOrgId: mocks.canDelete,
}));

vi.mock('#server/utils/organisation', () => ({
  doesOrganisationExist: mocks.organisationExists,
}));

vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return {
    ...original,
    useDrizzle: mocks.useDrizzle,
  };
});

import getOrganisation from '../../../../server/api/organisation/[orgId].get';
import listOrganisations from '../../../../server/api/organisation/index.get';
import patchOrganisation from '../../../../server/api/organisation/[orgId].patch';
import uploadOrganisationImage from '../../../../server/api/organisation/[orgId]/image.post';
import deleteOrganisation from '../../../../server/api/organisation/[orgId].delete';
import listMembers from '../../../../server/api/organisation/[orgId]/member/index.get';
import patchMember from '../../../../server/api/organisation/[orgId]/member/[memberId].patch';
import deleteMember from '../../../../server/api/organisation/[orgId]/member/[memberId].delete';
import listInvites from '../../../../server/api/organisation/[orgId]/invite/index.get';
import createInvite from '../../../../server/api/organisation/[orgId]/invite/index.post';
import deleteInvite from '../../../../server/api/organisation/[orgId]/invite/[inviteId]/index.delete';
import resendInvite from '../../../../server/api/organisation/[orgId]/invite/[inviteId]/resend.post';
import getInviteLink from '../../../../server/api/organisation/[orgId]/invite-link.get';
import listTeams from '../../../../server/api/organisation/[orgId]/team/index.get';
import createTeam from '../../../../server/api/organisation/[orgId]/team/index.post';
import patchTeam from '../../../../server/api/organisation/[orgId]/team/[teamId].patch';
import deleteTeam from '../../../../server/api/organisation/[orgId]/team/[teamId].delete';
import listTeamMembers from '../../../../server/api/organisation/[orgId]/team/[teamId]/member.get';
import addTeamMembers from '../../../../server/api/organisation/[orgId]/team/[teamId]/member.post';
import removeTeamMembers from '../../../../server/api/organisation/[orgId]/team/[teamId]/member.delete';
import listJoinRequests from '../../../../server/api/organisation/[orgId]/join-request/index.get';
import acceptJoinRequest from '../../../../server/api/organisation/[orgId]/join-request/[requestId]/accept.post';
import rejectJoinRequest from '../../../../server/api/organisation/[orgId]/join-request/[requestId]/reject.post';

type Handler = (event: RequestEvent) => unknown;
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
interface EndpointCase {
  name: string;
  handler: Handler;
  method: Method;
  params: Record<string, string>;
  body?: unknown;
}

const ids = {
  orgId: '10000000-0000-4000-8000-000000000001',
  memberId: '40000000-0000-4000-8000-000000000001',
  inviteId: '90000000-0000-4000-8000-000000000001',
  teamId: '60000000-0000-4000-8000-000000000001',
  requestId: 'a0000000-0000-4000-8000-000000000001',
};

const readEndpoints: EndpointCase[] = [
  {
    name: 'organisation detail',
    handler: getOrganisation,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
  {
    name: 'members list',
    handler: listMembers,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
  {
    name: 'team list',
    handler: listTeams,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
  {
    name: 'team member list',
    handler: listTeamMembers,
    method: 'GET',
    params: { orgId: ids.orgId, teamId: ids.teamId },
  },
  {
    name: 'join request list',
    handler: listJoinRequests,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
];

const updateEndpoints: EndpointCase[] = [
  {
    name: 'organisation image upload',
    handler: uploadOrganisationImage,
    method: 'POST',
    params: { orgId: ids.orgId },
  },
  {
    name: 'invite link',
    handler: getInviteLink,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
  {
    name: 'organisation update',
    handler: patchOrganisation,
    method: 'PATCH',
    params: { orgId: ids.orgId },
    body: { name: 'Updated' },
  },
  {
    name: 'member role update',
    handler: patchMember,
    method: 'PATCH',
    params: { orgId: ids.orgId, memberId: ids.memberId },
    body: { role: 'admin' },
  },
  {
    name: 'member removal',
    handler: deleteMember,
    method: 'DELETE',
    params: { orgId: ids.orgId, memberId: ids.memberId },
  },
  {
    name: 'invite list',
    handler: listInvites,
    method: 'GET',
    params: { orgId: ids.orgId },
  },
  {
    name: 'invite creation',
    handler: createInvite,
    method: 'POST',
    params: { orgId: ids.orgId },
    body: { email: 'new-member@example.com' },
  },
  {
    name: 'invite removal',
    handler: deleteInvite,
    method: 'DELETE',
    params: { orgId: ids.orgId, inviteId: ids.inviteId },
  },
  {
    name: 'invite resend',
    handler: resendInvite,
    method: 'POST',
    params: { orgId: ids.orgId, inviteId: ids.inviteId },
  },
  {
    name: 'team creation',
    handler: createTeam,
    method: 'POST',
    params: { orgId: ids.orgId },
    body: { name: 'New team' },
  },
  {
    name: 'team update',
    handler: patchTeam,
    method: 'PATCH',
    params: { orgId: ids.orgId, teamId: ids.teamId },
    body: { name: 'Updated team' },
  },
  {
    name: 'team removal',
    handler: deleteTeam,
    method: 'DELETE',
    params: { orgId: ids.orgId, teamId: ids.teamId },
  },
  {
    name: 'team member creation',
    handler: addTeamMembers,
    method: 'POST',
    params: { orgId: ids.orgId, teamId: ids.teamId },
    body: { memberIds: [ids.memberId] },
  },
  {
    name: 'team member removal',
    handler: removeTeamMembers,
    method: 'DELETE',
    params: { orgId: ids.orgId, teamId: ids.teamId },
    body: { memberIds: [ids.memberId] },
  },
  {
    name: 'join request acceptance',
    handler: acceptJoinRequest,
    method: 'POST',
    params: { orgId: ids.orgId, requestId: ids.requestId },
  },
  {
    name: 'join request rejection',
    handler: rejectJoinRequest,
    method: 'POST',
    params: { orgId: ids.orgId, requestId: ids.requestId },
  },
];

const endpoints = [...readEndpoints, ...updateEndpoints];
const unregister = endpoints.map((testCase, index) => {
  const path = `/api/runtime-organisation-management/${index}`;
  return Object.assign({}, testCase, {
    path,
    unregister: registerEndpoint(path, {
      method: testCase.method,
      handler: event => {
        event.context.params = testCase.params;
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

afterAll(() => {
  unregister.forEach(endpoint => endpoint.unregister());
});

describe('organisation management authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.organisationExists.mockResolvedValue(true);
    mocks.canRead.mockResolvedValue(false);
    mocks.canUpdate.mockResolvedValue(false);
    mocks.canDelete.mockResolvedValue(false);
    mocks.useDrizzle.mockImplementation(() => {
      throw new Error('database access after failed authorization');
    });
  });

  it.each(readEndpoints.map(endpoint => endpoint.name))('%s rejects an organisation outsider', async name => {
    const endpoint = unregister.find(candidate => candidate.name === name)!;
    await expect($fetch(endpoint.path)).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.useDrizzle).not.toHaveBeenCalled();
  });

  it.each(updateEndpoints.map(endpoint => endpoint.name))(
    '%s rejects a regular member before database access',
    async name => {
      const endpoint = unregister.find(candidate => candidate.name === name)!;
      await expect(
        $fetch(endpoint.path, {
          method: endpoint.method,
          body: endpoint.body,
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(mocks.useDrizzle).not.toHaveBeenCalled();
    },
  );

  it('organisation deletion requires the owner role', async () => {
    const path = '/api/runtime-organisation-management/delete';
    const stop = registerEndpoint(path, {
      method: 'DELETE',
      handler: event => {
        event.context.params = { orgId: ids.orgId };
        return deleteOrganisation(event);
      },
    });

    await expect($fetch(path, { method: 'DELETE' })).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(mocks.useDrizzle).not.toHaveBeenCalled();
    stop();
  });

  it('organisation list rejects an unauthenticated request', async () => {
    mocks.requireUser.mockRejectedValue(createError({ status: 401, message: 'Unauthorized' }));
    const path = '/api/runtime-organisation-management/list';
    const stop = registerEndpoint(path, {
      method: 'GET',
      handler: listOrganisations,
    });

    await expect($fetch(path)).rejects.toMatchObject({ statusCode: 401 });
    expect(mocks.useDrizzle).not.toHaveBeenCalled();
    stop();
  });
});
