import type { FetchError } from 'ofetch';
import { navigateTo, useNuxtApp } from '#app';
import { $fetch, useToast, useUserSession } from '#imports';
import { useOrganisation } from '~/composables/organisation';

export function useAuth() {
  const { $i18n } = useNuxtApp();
  const toast = useToast();
  const { ready, loggedIn, clear } = useUserSession();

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
    useOrganisation().currentOrganisationId.value = undefined;
    await clear();
    await navigateTo('/auth');
  }

  return {
    isLoggedIn: () => ready.value && loggedIn.value,
    refresh,
    logout,
  };
}
