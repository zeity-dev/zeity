import { createError, defineHandler } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { getSafeRouterParams } from '#server/utils/zod';
import { and, eq } from '@zeity/database';
import { times } from '@zeity/database/time';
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

  const existing = await findTimeById(params.data.id);
  if (!existing) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const organisationMemberId = await getOrganisationMemberByUserId(
    organisation.value,
    session.user.id,
  ).then(member => member?.id);

  if (!organisationMemberId) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  if (
    !canAccessMemberOwnedResource(
      organisationMemberId,
      organisation.value,
      existing.organisationMemberId,
      existing.organisationId,
    )
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  await useDrizzle()
    .delete(times)
    .where(
      and(
        eq(times.id, params.data.id),
        eq(times.organisationId, organisation.value),
        eq(times.organisationMemberId, organisationMemberId),
      ),
    )
    .returning();

  return new Response(null, { status: 204 });
});
