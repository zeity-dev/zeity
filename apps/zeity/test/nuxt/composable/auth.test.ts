import { ref } from 'vue';
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '~/composables/auth';

const { useUserSessionMock } = vi.hoisted(() => ({
  useUserSessionMock: vi.fn(() => ({
    ready: ref(true),
    loggedIn: ref(true),
    clear: vi.fn(),
    fetch: vi.fn(),
  })),
}));

const { setCurrentOrganisationIdMock } = vi.hoisted(() => ({
  setCurrentOrganisationIdMock: vi.fn<(id: string | null | undefined) => void>(),
}));

const fetchMock = vi.hoisted(() => vi.fn());
const navigateToMock = vi.hoisted(() => vi.fn());
const addToastMock = vi.hoisted(() => vi.fn());
mockNuxtImport('useUserSession', () => useUserSessionMock);
mockNuxtImport('useToast', () => () => ({ add: addToastMock }));
mockNuxtImport('useOrganisation', () => () => ({
  currentOrganisationId: ref(undefined),
  setCurrentOrganisationId: setCurrentOrganisationIdMock,
  getAllOrganisations: vi.fn(() => ref([])),
  findOrganisationById: vi.fn(() => ref(undefined)),
}));
mockNuxtImport('navigateTo', () => navigateToMock);
mockNuxtImport('$fetch', () => fetchMock);

describe('auth composable', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useUserSessionMock.mockImplementation(() => ({
      ready: ref(true),
      loggedIn: ref(true),
      clear: vi.fn(),
      fetch: vi.fn(),
    }));
  });

  describe('refresh', () => {
    it('should refresh the session', async () => {
      fetchMock.mockResolvedValueOnce(null);
      await expect(useAuth().refresh()).resolves.not.toThrow();
      expect(fetchMock).toHaveBeenCalledWith('/api/_auth/refresh');
    });

    it('should handle session expiration', async () => {
      const sessionClearMock = vi.fn();
      useUserSessionMock.mockImplementationOnce(() => ({
        ready: ref(true),
        loggedIn: ref(true),
        clear: sessionClearMock,
        fetch: vi.fn(),
      }));
      fetchMock.mockRejectedValueOnce(
        Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
      );

      await useAuth().refresh();

      expect(addToastMock).toHaveBeenCalledWith({
        title: 'Session expired',
        description: 'Your session has expired. Please log in again to continue.',
        color: 'warning',
        icon: 'i-lucide-alert-triangle',
      });
      expect(sessionClearMock).toHaveBeenCalled();
      expect(navigateToMock).toHaveBeenCalledWith('/auth');
    });

    it('should not logout on network error', async () => {
      fetchMock.mockRejectedValueOnce(new Error('Failed to fetch'));

      await useAuth().refresh();

      expect(addToastMock).not.toHaveBeenCalled();
      expect(navigateToMock).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('should clear the session and navigate to auth page', async () => {
      const sessionClearMock = vi.fn();
      useUserSessionMock.mockImplementationOnce(() => ({
        ready: ref(true),
        loggedIn: ref(true),
        clear: sessionClearMock,
        fetch: vi.fn(),
      }));

      await useAuth().logout();

      expect(setCurrentOrganisationIdMock).toHaveBeenCalledWith(null);
      expect(sessionClearMock).toHaveBeenCalled();
      expect(navigateToMock).toHaveBeenCalledWith('/auth');
    });
  });
});
