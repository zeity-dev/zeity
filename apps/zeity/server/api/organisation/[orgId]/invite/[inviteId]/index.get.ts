import { createError, defineHandler, getValidatedQuery } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { getSafeRouterParams } from '#server/utils/zod';
import { and, eq } from '@zeity/database';
import { organisationInvites } from '@zeity/database/organisation-invite';
import { canUserUpdateOrganisationByOrgId } from '~~/server/utils/organisation-permission';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const params = await getSafeRouterParams(
    event,
    z.object({
      orgId: z.uuid(),
      inviteId: z.uuid(),
    }).safeParse,
  );
  if (!params.success) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const query = await getValidatedQuery(
    event,
    z.object({
      offset: z.coerce.number().int().nonnegative().default(0),
      limit: z.coerce.number().int().positive().lte(500).default(10),
    }).safeParse,
  );
  if (!query.success) {
    throw createError({
      data: query.error,
      status: 400,
      message: 'Invalid request queries',
    });
  }

  if (!(await canUserUpdateOrganisationByOrgId(session.user, params.data.orgId))) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const result = await useDrizzle()
    .select()
    .from(organisationInvites)
    .where(
      and(
        eq(organisationInvites.id, params.data.inviteId),
        eq(organisationInvites.organisationId, params.data.orgId),
      ),
    )
    .limit(1)
    .then(rows => rows[0]);

  if (!result) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  return result;
});
