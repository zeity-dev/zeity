import { describe, expect, it } from 'vitest';
import {
  ORGANISATION_MEMBER_ROLE_ADMIN,
  ORGANISATION_MEMBER_ROLE_MEMBER,
  ORGANISATION_MEMBER_ROLE_OWNER,
} from '@zeity/types/organisation';
import {
  belongsToOrganisation,
  canAccessMemberOwnedResource,
  canChangeOrganisationMemberRole,
  canFilterOrganisationMemberTasks,
  canFilterOrganisationMembersTimes,
  isOrganisationMemberPrivileged,
} from '../../../server/utils/organisation-policy';

const members = {
  owner: { id: 'owner-member', role: ORGANISATION_MEMBER_ROLE_OWNER },
  admin: { id: 'admin-member', role: ORGANISATION_MEMBER_ROLE_ADMIN },
  member: { id: 'member', role: ORGANISATION_MEMBER_ROLE_MEMBER },
} as const;

describe('organisation authorization policy', () => {
  it.each([
    [members.owner, true],
    [members.admin, true],
    [members.member, false],
  ] as const)('recognizes privileged role $role', (member, expected) => {
    expect(isOrganisationMemberPrivileged(member)).toBe(expected);
  });

  it.each([
    [members.owner, ['other-member'], true],
    [members.admin, ['member-a', 'member-b'], true],
    [members.member, undefined, true],
    [members.member, ['member'], true],
    [members.member, ['other-member'], false],
    [members.member, ['member', 'other-member'], false],
  ] as const)('applies time visibility rules', (member, requested, expected) => {
    expect(
      canFilterOrganisationMembersTimes(member, requested ? [...requested] : undefined),
    ).toBe(expected);
  });

  it.each([
    [members.owner, ['other-member'], true],
    [members.admin, ['member-a', 'member-b'], true],
    [members.member, undefined, true],
    [members.member, ['member'], true],
    [members.member, ['other-member'], false],
  ] as const)('applies task visibility rules', (member, requested, expected) => {
    expect(
      canFilterOrganisationMemberTasks(member, requested ? [...requested] : undefined),
    ).toBe(expected);
  });

  it.each([
    ['org-a', 'org-a', true],
    ['org-a', 'org-b', false],
    ['org-a', undefined, false],
    ['org-a', null, false],
  ] as const)('binds resources to one organisation', (actorOrg, resourceOrg, expected) => {
    expect(belongsToOrganisation(actorOrg, resourceOrg)).toBe(expected);
  });

  it.each([
    ['member', 'org-a', 'member', 'org-a', true],
    ['member', 'org-a', 'other-member', 'org-a', false],
    ['member', 'org-a', 'member', 'org-b', false],
    [undefined, 'org-a', 'member', 'org-a', false],
  ] as const)(
    'allows only the owning member in the same organisation',
    (actor, actorOrg, resourceMember, resourceOrg, expected) => {
      expect(
        canAccessMemberOwnedResource(actor, actorOrg, resourceMember, resourceOrg),
      ).toBe(expected);
    },
  );

  it.each([
    [
      ORGANISATION_MEMBER_ROLE_ADMIN,
      ORGANISATION_MEMBER_ROLE_MEMBER,
      ORGANISATION_MEMBER_ROLE_OWNER,
      false,
    ],
    [
      ORGANISATION_MEMBER_ROLE_ADMIN,
      ORGANISATION_MEMBER_ROLE_OWNER,
      ORGANISATION_MEMBER_ROLE_MEMBER,
      false,
    ],
    [
      ORGANISATION_MEMBER_ROLE_ADMIN,
      ORGANISATION_MEMBER_ROLE_MEMBER,
      ORGANISATION_MEMBER_ROLE_ADMIN,
      true,
    ],
    [
      ORGANISATION_MEMBER_ROLE_OWNER,
      ORGANISATION_MEMBER_ROLE_MEMBER,
      ORGANISATION_MEMBER_ROLE_OWNER,
      true,
    ],
    [
      ORGANISATION_MEMBER_ROLE_OWNER,
      ORGANISATION_MEMBER_ROLE_OWNER,
      ORGANISATION_MEMBER_ROLE_MEMBER,
      true,
    ],
  ] as const)(
    'enforces role hierarchy for %s changing %s to %s',
    (actor, current, next, expected) => {
      expect(canChangeOrganisationMemberRole(actor, current, next)).toBe(expected);
    },
  );
});
