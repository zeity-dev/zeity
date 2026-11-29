import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { and, eq, useDrizzle } from '#server/utils/drizzle';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { canChangeOrganisationMemberRole } from '#server/utils/organisation-policy';
import { getSafeRouterParams } from '#server/utils/zod';
import { organisationMembers } from '@zeity/database/organisation-member';
import { ORGANISATION_MEMBER_ROLES } from '@zeity/types/organisation';
import { countOrganisationMemberOwner } from '~~/server/utils/organisation';
import { canUserUpdateOrganisationByOrgId } from '~~/server/utils/organisation-permission';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const params = await getSafeRouterParams(
    event,
    z.object({
      orgId: z.uuid(),
      memberId: z.uuid(),
    }).safeParse,
  );
  if (!params.success) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const body = await readValidatedBody(
    event,
    z
      .object({
        role: z.enum(ORGANISATION_MEMBER_ROLES),
      })
      .partial().safeParse,
  );
  if (!body.success) {
    throw createError({
      data: body.error,
      status: 400,
      message: 'Invalid request body',
    });
  }

  if (!(await canUserUpdateOrganisationByOrgId(session.user, params.data.orgId))) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const actor = await getOrganisationMemberByUserId(params.data.orgId, session.user.id);
  if (!actor) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const target = await useDrizzle()
    .select()
    .from(organisationMembers)
    .where(
      and(
        eq(organisationMembers.organisationId, params.data.orgId),
        eq(organisationMembers.id, params.data.memberId),
      ),
    )
    .limit(1)
    .then(members => members[0]);
  if (!target) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  if (body.data.role && !canChangeOrganisationMemberRole(actor.role, target.role, body.data.role)) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const result = await useDrizzle().transaction(async tx => {
    const txResult = await tx
      .update(organisationMembers)
      .set(body.data)
      .where(
        and(
          eq(organisationMembers.organisationId, params.data.orgId),
          eq(organisationMembers.id, params.data.memberId),
        ),
      );

    // check if organisation has at least one owner
    const ownerCount = await countOrganisationMemberOwner(params.data.orgId, tx);

    if (ownerCount < 1) {
      throw createError({
        status: 400,
        message: 'Organisation must have at least one owner',
      });
    }

    return txResult;
  });

  return result;
});
