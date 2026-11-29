import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn<(...args: unknown[]) => unknown>(),
  canReadOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  canUpdateOrganisation: vi.fn<(...args: unknown[]) => unknown>(),
  organisationExists: vi.fn<(...args: unknown[]) => unknown>(),
  selectRows: vi.fn<() => unknown[]>(),
}));

vi.mock('#server/utils/auth', () => ({
  requireAuthenticatedUserSession: mocks.requireUser,
}));

vi.mock('#server/utils/organisation', () => ({
  doesOrganisationExist: mocks.organisationExists,
}));

vi.mock('~~/server/utils/organisation-permission', () => ({
  canUserReadOrganisationByOrgId: mocks.canReadOrganisation,
  canUserUpdateOrganisationByOrgId: mocks.canUpdateOrganisation,
}));

vi.mock('#server/utils/drizzle', async importOriginal => {
  const original = await importOriginal<typeof import('#server/utils/drizzle')>();
  return {
    ...original,
    useDrizzle: () => ({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve(mocks.selectRows()),
          }),
        }),
      }),
    }),
  };
});

import getInvite from '../../../../server/api/organisation/[orgId]/invite/[inviteId]/index.get';
import getTeam from '../../../../server/api/organisation/[orgId]/team/[teamId].get';

const unregisterTeam = registerEndpoint('/api/runtime-organisation/team', {
  handler: event => {
    event.context.params = {
      orgId: '10000000-0000-4000-8000-000000000001',
      teamId: '60000000-0000-4000-8000-000000000002',
    };
    return getTeam(event);
  },
  method: 'GET',
});
const unregisterInvite = registerEndpoint('/api/runtime-organisation/invite', {
  handler: event => {
    Object.defineProperty(event, 'url', {
      value: new URL('http://localhost/api/runtime-organisation/invite'),
      configurable: true,
    });
    event.context.params = {
      orgId: '10000000-0000-4000-8000-000000000001',
      inviteId: '90000000-0000-4000-8000-000000000002',
    };
    return getInvite(event);
  },
  method: 'GET',
});

afterAll(() => {
  unregisterTeam();
  unregisterInvite();
});

describe('organisation resource authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user: { id: 'admin-a' } });
    mocks.canReadOrganisation.mockResolvedValue(true);
    mocks.canUpdateOrganisation.mockResolvedValue(true);
    mocks.organisationExists.mockResolvedValue(true);
    mocks.selectRows.mockReturnValue([]);
  });

  it('returns 404 when a team belongs to another organisation', async () => {
    await expect(
      $fetch('/api/runtime-organisation/team'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns 404 when an invite belongs to another organisation', async () => {
    await expect(
      $fetch('/api/runtime-organisation/invite'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects a member without update permission before loading an invite', async () => {
    mocks.canUpdateOrganisation.mockResolvedValue(false);

    await expect(
      $fetch('/api/runtime-organisation/invite'),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.selectRows).not.toHaveBeenCalled();
  });
});
