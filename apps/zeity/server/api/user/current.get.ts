import { createError, defineHandler } from 'nuxt/server';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { useDrizzle } from '#server/utils/drizzle';
import { asc, eq } from '@zeity/database';
import { organisations } from '@zeity/database/organisation';
import { organisationMembers } from '@zeity/database/organisation-member';
import { users } from '@zeity/database/user';
import { userAccounts } from '@zeity/database/user-account';

export default defineHandler(async event => {
  const session = await requireUserSession(event);

  const db = useDrizzle();
  const user = await db
    .select({
      id: users.id,
      name: users.name,
      image: users.image,
      email: users.email,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1)
    .then(rows => rows[0])
    .then(user => ({
      ...user,
      emailVerified: Boolean(user?.emailVerified),
    }));

  if (!user?.id) {
    throw createError({
      status: 404,
      message: 'User not found',
    });
  }

  const [providers, orgs] = await Promise.all([
    // providers
    db
      .select({
        providerId: userAccounts.providerId,
      })
      .from(userAccounts)
      .where(eq(userAccounts.userId, user.id))
      .then(rows => rows.map(row => row.providerId)),

    // organizations
    db
      .select({
        id: organisations.id,
        name: organisations.name,
        image: organisations.image,
        member: {
          id: organisationMembers.id,
          role: organisationMembers.role,
        },
      })
      .from(organisations)
      .leftJoin(organisationMembers, eq(organisationMembers.organisationId, organisations.id))
      .where(eq(organisationMembers.userId, user.id))
      .orderBy(asc(organisations.name)),
  ]);

  return {
    user,
    providers,
    organisations: orgs,
  };
});
