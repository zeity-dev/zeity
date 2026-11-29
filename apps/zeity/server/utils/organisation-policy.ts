import type { OrganisationMember } from '@zeity/database/organisation-member';
import type { OrganisationMemberRole } from '@zeity/types/organisation';
import {
  ORGANISATION_MEMBER_ROLE_ADMIN,
  ORGANISATION_MEMBER_ROLE_OWNER,
} from '@zeity/types/organisation';

export function isOrganisationMemberPrivileged(member: Pick<OrganisationMember, 'role'>) {
  return (
    member.role === ORGANISATION_MEMBER_ROLE_OWNER || member.role === ORGANISATION_MEMBER_ROLE_ADMIN
  );
}

export function canFilterOrganisationMembersTimes(
  member: Pick<OrganisationMember, 'id' | 'role'>,
  requestedMemberIds: string[] | undefined,
) {
  return (
    !requestedMemberIds ||
    member.role === ORGANISATION_MEMBER_ROLE_OWNER ||
    member.role === ORGANISATION_MEMBER_ROLE_ADMIN ||
    requestedMemberIds.every(memberId => memberId === member.id)
  );
}

export function canFilterOrganisationMemberTasks(
  member: Pick<OrganisationMember, 'id' | 'role'>,
  requestedMemberIds: string[] | undefined,
) {
  return (
    !requestedMemberIds ||
    isOrganisationMemberPrivileged(member) ||
    requestedMemberIds.every(memberId => memberId === member.id)
  );
}

export function belongsToOrganisation(
  organisationId: string,
  resourceOrganisationId: string | null | undefined,
) {
  return resourceOrganisationId === organisationId;
}

export function canAccessMemberOwnedResource(
  actorMemberId: string | null | undefined,
  actorOrganisationId: string,
  resourceMemberId: string | null | undefined,
  resourceOrganisationId: string | null | undefined,
) {
  return (
    Boolean(actorMemberId) &&
    resourceMemberId === actorMemberId &&
    belongsToOrganisation(actorOrganisationId, resourceOrganisationId)
  );
}

export function canChangeOrganisationMemberRole(
  actorRole: OrganisationMemberRole,
  currentRole: OrganisationMemberRole,
  nextRole: OrganisationMemberRole,
) {
  if (actorRole === ORGANISATION_MEMBER_ROLE_OWNER) {
    return true;
  }

  return (
    actorRole === ORGANISATION_MEMBER_ROLE_ADMIN &&
    currentRole !== ORGANISATION_MEMBER_ROLE_OWNER &&
    nextRole !== ORGANISATION_MEMBER_ROLE_OWNER
  );
}
