import { watch } from 'vue';
import { defineNuxtPlugin } from '#app';
import { useUserSession } from '#imports';
import { useOrganisation } from '~/composables/organisation';
import { useUser } from '~/composables/user';

export default defineNuxtPlugin(async () => {
  const { loggedIn, ready } = useUserSession();
  const { fetchUser, reset } = useUser();
  const {
    currentOrganisationId,
    setCurrentOrganisationId,
    getAllOrganisations,
    findOrganisationById,
  } = useOrganisation();

  watch(
    () => [ready.value, loggedIn.value] as const,
    async ([isReady, isLoggedIn]) => {
      if (!isReady) return;

      if (isLoggedIn) {
        await fetchUser();
        const orgId = currentOrganisationId.value;
        if (orgId && findOrganisationById(orgId).value) {
          setCurrentOrganisationId(orgId);
        } else {
          setCurrentOrganisationId(getAllOrganisations().value[0]?.id ?? null);
        }
      } else {
        reset();
      }
    },
    { immediate: true },
  );
});
