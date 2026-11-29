import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { userIdBelongsToOrganisation } from '#server/utils/organisation-permission';
import { getSafeRouterParams } from '#server/utils/zod';
import { and, eq } from '@zeity/database';
import { userSettings } from '@zeity/database/user-settings';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const params = await getSafeRouterParams(
    event,
    z.object({
      orgId: z.uuid(),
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
        locale: z.string().optional(),
        openTimeDetailsOnStart: z.boolean().optional(),
        openTimeDetailsOnStop: z.boolean().optional(),
        calculateBreaks: z.boolean().optional(),
        roundTimes: z.boolean().optional(),
        themeMode: z.string().optional(),
        themeColor: z.string().optional(),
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

  if (Object.keys(body.data).length === 0) {
    throw createError({
      status: 400,
      message: 'Invalid request body',
    });
  }

  if (
    !(await userIdBelongsToOrganisation(session.user.id, {
      id: params.data.orgId,
    }))
  ) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  const settings = await useDrizzle()
    .insert(userSettings)
    .values({ ...body.data, userId: session.user.id, organisationId: params.data.orgId })
    .onConflictDoUpdate({
      target: [userSettings.userId, userSettings.organisationId],
      set: body.data,
      setWhere: and(
        eq(userSettings.userId, session.user.id),
        eq(userSettings.organisationId, params.data.orgId),
      ),
    })
    .returning({
      id: userSettings.id,

      locale: userSettings.locale,
      openTimeDetailsOnStart: userSettings.openTimeDetailsOnStart,
      openTimeDetailsOnStop: userSettings.openTimeDetailsOnStop,
      calculateBreaks: userSettings.calculateBreaks,
      roundTimes: userSettings.roundTimes,
      themeMode: userSettings.themeMode,
      themeColor: userSettings.themeColor,

      organisationId: userSettings.organisationId,
    })
    .then(rows => rows[0]);

  return settings;
});
