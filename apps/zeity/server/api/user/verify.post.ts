import { createError, defineHandler, readValidatedBody } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { eq, useDrizzle } from '#server/utils/drizzle';
import { users } from '@zeity/database/user';
import { OTP_TYPE_EMAIL_VERIFICATION, deleteUsersOTPs } from '~~/server/utils/auth-otp';
import { refreshUserSession } from '~~/server/utils/user-session';
import { isUserVerified, verifyEmailVerificationOTP } from '~~/server/utils/user-verification';

export default defineHandler(async event => {
  const { user } = await requireUserSession(event);

  const query = await readValidatedBody(
    event,
    z.object({
      code: z.string().length(6),
    }).safeParse,
  );
  if (!query.success) {
    throw createError({
      data: query.error,
      status: 400,
      message: 'Invalid request query',
    });
  }

  // verify otp
  const otp = await verifyEmailVerificationOTP(user.id, query.data.code).catch((e: unknown) => {
    console.error(e);
    return null;
  });

  // if token is invalid or userId in token does not match the session user id
  if (!otp) {
    throw createError({
      status: 400,
      message: 'Invalid otp',
    });
  }

  await deleteUsersOTPs(user.id, OTP_TYPE_EMAIL_VERIFICATION);

  // check if email is already verified
  const emailVerified = await isUserVerified(user.id);

  if (emailVerified) {
    throw createError({
      status: 400,
      message: 'Email already verified',
    });
  }

  // update user emailVerified
  await useDrizzle()
    .update(users)
    .set({
      emailVerified: new Date(),
    })
    .where(eq(users.id, user.id));

  await refreshUserSession(event);

  return new Response(null, { status: 202 });
});
