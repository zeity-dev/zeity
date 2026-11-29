import { createError, defineHandler, getValidatedQuery } from 'nuxt/server';
import { z } from 'zod';
import { requireAuthenticatedUserSession as requireUserSession } from '#server/utils/auth';
import { gte, lte, useDrizzle } from '#server/utils/drizzle';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';
import { canFilterOrganisationMembersTimes } from '#server/utils/organisation-policy';
import { requireOrganisationSession } from '#server/utils/organisation-session';
import { and, desc, eq, inArray } from '@zeity/database';
import { times } from '@zeity/database/time';
import { getOrganisationMembersByMemberIds } from '~~/server/utils/organisation';
import { isPrivilegedOrganisationMember } from '~~/server/utils/organisation-permission';
import { doesProjectsBelongsToOrganisation } from '~~/server/utils/project';
import { coerceArray } from '~~/server/utils/zod';

export default defineHandler(async event => {
  const session = await requireUserSession(event);
  const organisation = await requireOrganisationSession(event);

  const query = await getValidatedQuery(
    event,
    z.object({
      offset: z.coerce.number().int().nonnegative().default(0),
      limit: z.coerce.number().int().positive().lte(500).default(40),

      organisationMemberId: coerceArray(z.uuid()).optional(),
      projectId: coerceArray(z.uuid()).optional(),
      rangeStart: z.coerce.date().optional(),
      rangeEnd: z.coerce.date().optional(),
    }).safeParse,
  );

  if (!query.success) {
    throw createError({
      data: query.error,
      status: 400,
      message: 'Invalid request queries',
    });
  }

  const whereStatements = [eq(times.organisationId, organisation.value)];

  const organisationMember = await getOrganisationMemberByUserId(
    organisation.value,
    session.user.id,
  );
  if (!organisationMember) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  if (!canFilterOrganisationMembersTimes(organisationMember, query.data.organisationMemberId)) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  if (query.data.organisationMemberId) {
    const organisationMemberIds = await getOrganisationMembersByMemberIds(
      organisation.value,
      query.data.organisationMemberId,
    ).then(members => members.map(member => member.id));

    // check if all organisationMemberIds belongs to the organisation
    if (organisationMemberIds.length !== query.data.organisationMemberId.length) {
      throw createError({
        status: 403,
        message: 'Forbidden',
      });
    }

    whereStatements.push(inArray(times.organisationMemberId, organisationMemberIds));
  } else {
    // if the user is not a privileged member, they can only see their own times
    if (!isPrivilegedOrganisationMember(organisationMember)) {
      whereStatements.push(eq(times.organisationMemberId, organisationMember.id));
    }
  }

  if (query.data.projectId) {
    // check if the project belongs to the organisation
    const isOrganisationProject = await doesProjectsBelongsToOrganisation(
      query.data.projectId,
      organisation.value,
    );
    if (!isOrganisationProject) {
      throw createError({
        status: 403,
        message: 'Forbidden',
      });
    }

    whereStatements.push(inArray(times.projectId, query.data.projectId));
  }

  // date range
  if (query.data.rangeStart) {
    whereStatements.push(gte(times.start, query.data.rangeStart));
  }
  if (query.data.rangeEnd) {
    whereStatements.push(lte(times.start, query.data.rangeEnd));
  }

  const result = await useDrizzle()
    .select()
    .from(times)
    .where(and(...whereStatements))
    .orderBy(desc(times.start))
    .limit(query.data.limit)
    .offset(query.data.offset);

  return result;
});
