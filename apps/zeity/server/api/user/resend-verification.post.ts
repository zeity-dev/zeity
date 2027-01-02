import { createError, defineHandler } from 'nuxt/server';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { eq, useDrizzle } from '#server/utils/drizzle';
import { useMailer } from '#server/utils/mailer';
import { users } from '@zeity/database/user';
import { OTP_TYPE_EMAIL_VERIFICATION, deleteUsersOTPs } from '~~/server/utils/auth-otp';
import { createEmailVerificationOTP } from '~~/server/utils/user-verification';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const user = await useDrizzle()
    .select()
    .from(users)
    .where(eq(users.id, session.user.id))
    .then(rows => rows[0]);

  if (!user) {
    throw createError({
      status: 400,
      message: 'user not found',
    });
  }

  if (user.emailVerified) {
    throw createError({
      status: 400,
      message: 'Email already verified',
    });
  }

  // delete previous OTPs of the user
  await deleteUsersOTPs(user.id, OTP_TYPE_EMAIL_VERIFICATION);

  const otp = await createEmailVerificationOTP(session.user.id);
  await useMailer(event).sendVerificationMail({ email: user.email, name: user.name }, otp);

  return new Response(null, { status: 204 });
});
