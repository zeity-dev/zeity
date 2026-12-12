import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { useCookie } from '#app';
import { useUserSession } from '#imports';
import type { LocalOrganisation } from '~/types/local-user';
import { useLocalStorage } from '~/utils/localstorage';
import { useEntityStore } from './entityStore';

const ORGANISATION_COOKIE_NAME = 'organisation';
const ORGANISATIONS_STORAGE_KEY = 'organisations';

export const useOrganisationStore = defineStore('organisation', () => {
  const { loggedIn, ready } = useUserSession();

  const loading = ref(false);
  function setLoading(value: boolean) {
    loading.value = value;
  }

  // Organisations
  const organisationsStore = useEntityStore<LocalOrganisation>('organisations');

  function loadFromLocalStorage() {
    const organisations = useLocalStorage().getItem<LocalOrganisation[]>(ORGANISATIONS_STORAGE_KEY);
    if (!organisations) return;

    organisationsStore.upsertMany(organisations);
  }

  function init() {
    if (!ready.value || loggedIn.value) {
      loadFromLocalStorage();
    } else {
      useLocalStorage().removeItem(ORGANISATIONS_STORAGE_KEY);
    }
    watch(
      organisationsStore.getAll(),
      organisations => {
        useLocalStorage().setItem(ORGANISATIONS_STORAGE_KEY, organisations);
      },
      { immediate: true },
    );
  }

  const currentOrganisationCookie = useCookie(ORGANISATION_COOKIE_NAME, {
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365, // 1 year
    refresh: true,
  });

  function setCurrentOrganisationId(id: string | null | undefined) {
    if (currentOrganisationCookie.value === id) return;

    currentOrganisationCookie.value = id;
  }
  const currentOrganisationId = computed({
    get() {
      if (loggedIn.value) {
        return currentOrganisationCookie.value ?? undefined;
      }
      return undefined;
    },
    set(value) {
      setCurrentOrganisationId(value);
    },
  });
  const currentOrganisation = computed(() => {
    const id = currentOrganisationId.value;
    return id ? organisationsStore.findById(id).value : undefined;
  });

  function setOrganisations(organisations: LocalOrganisation[] = []) {
    organisationsStore.setEntities(organisations);
    // If no current organisation is set, set the first one
    autoSelectFirstOrganisation();
  }

  function upsertOrganisations(organisations: LocalOrganisation[] = []) {
    organisationsStore.upsertMany(organisations);
    // If no current organisation is set, set the first one
    autoSelectFirstOrganisation();
  }

  function autoSelectFirstOrganisation() {
    const allOrgs = organisationsStore.getAll().value;
    const currentId = currentOrganisationId.value;

    // No organisation selected yet → pick first available
    if (!currentId && allOrgs.length > 0) {
      setCurrentOrganisationId(allOrgs[0]?.id);
      return;
    }

    // Current organisation no longer exists (e.g., deleted on server) → pick first available
    if (currentId && allOrgs.length > 0) {
      const currentExists = organisationsStore.findById(currentId).value;
      if (!currentExists) {
        setCurrentOrganisationId(allOrgs[0]?.id);
      }
    }
  }

  return {
    init,
    loadFromLocalStorage,

    currentOrganisation,
    currentOrganisationId,
    setCurrentOrganisationId,

    setOrganisations,
    upsertOrganisations,

    getAllOrganisations: organisationsStore.getAll,
    findOrganisationById: organisationsStore.findById,
    findOrganisation: organisationsStore.find,

    insertOrganisation: organisationsStore.insert,
    updateOrganisation: organisationsStore.update,
    removeOrganisation: organisationsStore.remove,

    clearAllOrganisations: organisationsStore.clearAll,

    loading,
    setLoading,
  };
});
