import type { FetchError } from 'ofetch';
import { computed } from 'vue';
import { navigateTo, useNuxtApp } from '#app';
import { $fetch, useToast, useUserSession } from '#imports';
import { useOrganisation } from '~/composables/organisation';

export function useAuth() {
  const { $i18n } = useNuxtApp();
  const toast = useToast();
  const { ready, loggedIn, user, clear } = useUserSession();

  async function refresh() {
    if (!ready.value || !loggedIn.value) return;
    await $fetch('/api/_auth/refresh').catch(async (error: FetchError) => {
      // network error while offline — don't logout
      if (!error.response) return;

      toast.add({
        title: $i18n.t('auth.expired.title'),
        description: $i18n.t('auth.expired.description'),
        color: 'warning',
        icon: 'i-lucide-alert-triangle',
      });
      await logout();
    });
  }

  async function logout() {
    useOrganisation().setCurrentOrganisationId(null);
    await clear();
    await navigateTo('/auth');
  }

  return {
    user: user,
    isLoggedIn: computed(() => ready.value && loggedIn.value),
    refresh,
    logout,
  };
}
