import { createError, defineHandler } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { and, useDrizzle } from '#server/utils/drizzle';
import { getSafeRouterParams } from '#server/utils/zod';
import { eq } from '@zeity/database';
import { userAccounts } from '@zeity/database/user-account';
import { AUTH_PROVIDERS } from '~~/server/utils/auth-providers';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const params = await getSafeRouterParams(
    event,
    z.object({
      providerId: z.enum(AUTH_PROVIDERS),
    }).safeParse,
  );

  if (!params.success) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  const account = await useDrizzle()
    .select()
    .from(userAccounts)
    .where(
      and(
        eq(userAccounts.userId, session.user.id),
        eq(userAccounts.providerId, params.data.providerId),
      ),
    )
    .limit(1)
    .then(rows => rows[0]);

  if (!account) {
    throw createError({
      status: 404,
      message: 'Not Found',
    });
  }

  await useDrizzle().delete(userAccounts).where(eq(userAccounts.id, account.id)).returning();

  return new Response(null, { status: 204 });
});
