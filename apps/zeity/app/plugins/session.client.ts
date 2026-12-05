import { useDebounceFn, useEventListener, useIntervalFn } from '@vueuse/core';
import { defineNuxtPlugin } from '#app';
import { useUserSession } from '#imports';
import { useAuth } from '~/composables/auth';
import { useUser } from '~/composables/user';

interface SessionResumeOptions {
  isOnline: () => boolean;
  isVisible: () => boolean;
  isLoggedIn: () => boolean;
  refreshSession: () => Promise<void>;
  reloadUser: () => Promise<unknown>;
}

const RESUME_DEBOUNCE_MS = 100;
const SESSION_KEEP_ALIVE_INTERVAL_MS = 30 * 60 * 1000;

export function createSessionResumer({
  isOnline,
  isVisible,
  isLoggedIn,
  refreshSession,
  reloadUser,
}: SessionResumeOptions) {
  let isResuming = false;

  async function resume() {
    const canResume = isOnline() && isVisible() && isLoggedIn();
    if (!canResume || isResuming) return;

    isResuming = true;

    try {
      await refreshSession();

      if (isLoggedIn()) {
        await reloadUser();
      }
    } catch (error) {
      console.error('Failed to resume session:', error);
    } finally {
      isResuming = false;
    }
  }

  return useDebounceFn(resume, RESUME_DEBOUNCE_MS);
}

export default defineNuxtPlugin(() => {
  const { loggedIn } = useUserSession();
  const { refresh } = useAuth();
  const { reloadUser } = useUser();

  const resumeSession = createSessionResumer({
    isOnline: () => navigator.onLine,
    isVisible: () => document.visibilityState === 'visible',
    isLoggedIn: () => loggedIn.value,
    refreshSession: refresh,
    reloadUser,
  });

  const resumeWhenVisible = () => {
    if (document.visibilityState === 'visible') {
      void resumeSession();
    }
  };

  useEventListener(document, 'visibilitychange', resumeWhenVisible);
  useEventListener(window, 'focus', resumeSession);
  useEventListener(window, 'pageshow', resumeSession);
  useEventListener(window, 'online', resumeSession);

  useIntervalFn(async () => {
    if (!navigator.onLine || !loggedIn.value) return;

    try {
      await refresh();
    } catch (error) {
      console.error('Failed to keep session alive:', error);
    }
  }, SESSION_KEEP_ALIVE_INTERVAL_MS);
});
