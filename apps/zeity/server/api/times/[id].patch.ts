import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { getSafeRouterParams } from '#server/utils/zod';
import { and, eq } from '@zeity/database';
import { times } from '@zeity/database/time';
import { TIME_TYPES } from '@zeity/types';
import { doesProjectsBelongsToOrganisation } from '~~/server/utils/project';
import { findTimeById } from '~~/server/utils/time';
import { doesTasksBelongToOrganisation } from '~~/server/utils/task';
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

  const body = await readValidatedBody(
    event,
    z
      .object({
        type: z.enum(TIME_TYPES).optional(),
        start: z.coerce.date(),
        duration: z.coerce.number().nonnegative(),
        // tags: z.array(z.number()).optional(),
        projectId: z.uuid().nullable().optional(),
        taskId: z.uuid().nullable().optional(),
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

  if (body.data.projectId) {
    const isOrganisationProject = await doesProjectsBelongsToOrganisation(
      body.data.projectId,
      organisation.value,
    );
    if (!isOrganisationProject) {
      throw createError({
        status: 403,
        message: 'Forbidden',
      });
    }
  }

  if (
    body.data.taskId &&
    !(await doesTasksBelongToOrganisation(body.data.taskId, organisation.value))
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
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

  const result = await useDrizzle()
    .update(times)
    .set(body.data)
    .where(
      and(
        eq(times.id, params.data.id),
        eq(times.organisationId, organisation.value),
        eq(times.organisationMemberId, organisationMemberId),
      ),
    )
    .returning()
    .then(res => res[0]);

  return result;
});
