import { nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useOrganisationStore } from '../../../app/stores/organisationStore';

describe('organisationStore', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setActivePinia(createPinia());
  });

  it('loads organisations from localStorage', () => {
    vi.spyOn(localStorage, 'getItem').mockReturnValue(
      JSON.stringify([{ id: '1', name: 'Example', member: { id: 'm1', role: 'owner' } }]),
    );

    const store = useOrganisationStore();
    store.loadFromLocalStorage();

    expect(store.getAllOrganisations().value).toEqual([
      { id: '1', name: 'Example', member: { id: 'm1', role: 'owner' } },
    ]);
  });

  it('saves organisation changes to localStorage', async () => {
    const localStorageSpy = vi.spyOn(localStorage, 'setItem');
    const store = useOrganisationStore();
    store.init();

    store.setOrganisations([{ id: '1', name: 'Example', member: { id: 'm1', role: 'owner' } }]);
    await nextTick();

    expect(localStorageSpy).toHaveBeenCalledWith(
      'organisations',
      JSON.stringify([{ id: '1', name: 'Example', member: { id: 'm1', role: 'owner' } }]),
    );
  });
});
