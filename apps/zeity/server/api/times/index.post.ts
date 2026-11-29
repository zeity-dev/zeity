import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { times } from '@zeity/database/time';
import { TIME_TYPES, TIME_TYPE_MANUAL } from '@zeity/types';
import { doesProjectsBelongsToOrganisation } from '~~/server/utils/project';
import { doesTasksBelongToOrganisation } from '~~/server/utils/task';

export default defineHandler(async event => {
  const session = await requireUserSession(event);
  const organisation = await requireOrganisationSession(event);

  const body = await readValidatedBody(
    event,
    z.object({
      type: z.enum(TIME_TYPES).default(TIME_TYPE_MANUAL),
      start: z.coerce.date(),
      duration: z.coerce.number().nonnegative().default(0),
      // tags: z.array(z.number()).optional(),
      projectId: z.uuid().nullable().optional(),
      taskId: z.uuid().nullable().optional(),
      notes: z.string().optional(),
    }).safeParse,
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

  if (body.data.taskId) {
    const isOrganisationTask = await doesTasksBelongToOrganisation(
      body.data.taskId,
      organisation.value,
    );
    if (!isOrganisationTask) {
      throw createError({
        status: 403,
        message: 'Forbidden',
      });
    }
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

  const result = await useDrizzle()
    .insert(times)
    .values({
      ...body.data,
      organisationId: organisation.value,
      organisationMemberId,
    })
    .returning()
    .then(data => data[0]);

  if (!result) {
    console.error('Failed to create time', result);
    throw createError({
      status: 500,
      message: 'Failed to create time',
    });
  }

  return result;
});
