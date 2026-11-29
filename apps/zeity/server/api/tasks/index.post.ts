import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { tasks } from '@zeity/database/task';
import { TASK_RECURRENCE_FREQUENCIES } from '@zeity/types';
import { canUserUpdateOrganisationByOrgId } from '~~/server/utils/organisation-permission';
import { doesProjectsBelongsToOrganisation } from '~~/server/utils/project';

export default defineHandler(async event => {
  const session = await requireUserSession(event);
  const organisation = await requireOrganisationSession(event);

  if (!(await canUserUpdateOrganisationByOrgId(session.user, organisation.value))) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const body = await readValidatedBody(
    event,
    z.object({
      name: z.string().max(200),
      start: z.coerce.date(),
      duration: z.number().nonnegative().nullable().optional(),
      notes: z.string().optional(),
      projectId: z.uuid().nullable().optional(),
      recurrenceFrequency: z.enum(TASK_RECURRENCE_FREQUENCIES),
      recurrenceWeekdays: z.array(z.number().int().min(0).max(6)).default([]),
      recurrenceDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
      recurrenceEnd: z.coerce.date().nullable().optional(),
    }).safeParse,
  );

  if (!body.success) {
    throw createError({
      data: body.error,
      status: 400,
      message: 'Invalid request body',
    });
  }

  if (
    body.data.projectId &&
    !(await doesProjectsBelongsToOrganisation(body.data.projectId, organisation.value))
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const result = await useDrizzle()
    .insert(tasks)
    .values({
      ...body.data,
      organisationId: organisation.value,
    })
    .returning()
    .then(data => data[0]);

  if (!result) {
    throw createError({
      status: 500,
      message: 'Failed to create task',
    });
  }

  return result;
});
