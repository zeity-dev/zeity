import { createError, getCookie, setCookie, type RequestEvent } from 'nuxt/server';
import { requireUserSession } from '#imports';
import { getOrganisationMemberByUserId } from '#server/utils/organisation';

const ORGANISATION_COOKIE_NAME = 'organisation';

export function useOrganisationSession(event: RequestEvent) {
  const value = getCookie(event, ORGANISATION_COOKIE_NAME);

  return {
    value,
    setValue: (organisationId: string) => {
      setCookie(event, ORGANISATION_COOKIE_NAME, organisationId);
    },
  };
}

export async function requireOrganisationSession(event: RequestEvent) {
  const userSession = await requireUserSession(event);
  const organisationSession = useOrganisationSession(event);

  if (!organisationSession.value) {
    throw createError({
      status: 400,
      message: 'Organisation not set',
    });
  }

  const member = await getOrganisationMemberByUserId(
    organisationSession.value,
    userSession.user.id,
  );
  if (!member) {
    throw createError({
      status: 403,
      message: 'Forbidden',
    });
  }

  return {
    ...organisationSession,
    value: organisationSession.value,
  };
}
