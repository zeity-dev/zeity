import { createError, defineHandler } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { getSafeRouterParams } from '#server/utils/zod';
import { findTimeById } from '~~/server/utils/time';
import { canAccessMemberOwnedResource } from '#server/utils/organisation-policy';

export default defineHandler(async event => {
  const session = await requireUserSession(event);
  const organisation = await requireOrganisationSession(event);

  const params = await getSafeRouterParams(
    event,
    z.object({
      id: z.uuid(),
    }).safeParse,
  );

  if (!params.success) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const result = await findTimeById(params.data.id);
  if (!result) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const organisationMemberId = await getOrganisationMemberByUserId(
    organisation.value,
    session.user.id,
  ).then(member => member?.id);

  if (
    !canAccessMemberOwnedResource(
      organisationMemberId,
      organisation.value,
      result.organisationMemberId,
      result.organisationId,
    )
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  return result;
});
