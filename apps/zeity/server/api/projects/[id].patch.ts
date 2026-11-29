import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { getSafeRouterParams } from '#server/utils/zod';
import { and, eq } from '@zeity/database';
import { projects } from '@zeity/database/project';
import { PROJECT_STATUSES } from '@zeity/types';
import { userIdBelongsToOrganisation } from '~~/server/utils/organisation-permission';
import { findProjectById } from '~~/server/utils/project';
import { belongsToOrganisation } from '#server/utils/organisation-policy';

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

  const body = await readValidatedBody(
    event,
    z
      .object({
        name: z.string().max(150),
        status: z.enum(PROJECT_STATUSES),
        notes: z.string().optional(),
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

  const existing = await findProjectById(params.data.id);
  if (!existing || !belongsToOrganisation(organisation.value, existing.organisationId)) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  if (
    !(await userIdBelongsToOrganisation(session.user.id, {
      id: organisation.value,
    }))
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const result = await useDrizzle()
    .update(projects)
    .set(body.data)
    .where(and(eq(projects.id, params.data.id), eq(projects.organisationId, organisation.value)))
    .returning()
    .then(res => res[0]);

  return result;
});
