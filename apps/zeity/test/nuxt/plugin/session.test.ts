import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSessionResumer } from '~/plugins/session.client';

describe('session plugin', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes the session and reloads user data after resuming', async () => {
    vi.useFakeTimers();
    const refreshSession = vi.fn().mockResolvedValue(undefined);
    const reloadUser = vi.fn().mockResolvedValue(undefined);
    const resumeSession = createSessionResumer({
      isOnline: () => true,
      isVisible: () => true,
      isLoggedIn: () => true,
      refreshSession,
      reloadUser,
    });

    const resume = resumeSession();
    await vi.advanceTimersByTimeAsync(100);
    await resume;

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(reloadUser).toHaveBeenCalledOnce();
  });

  it('does not resume an offline or hidden session', async () => {
    vi.useFakeTimers();
    const refreshSession = vi.fn();
    const reloadUser = vi.fn();
    const resumeSession = createSessionResumer({
      isOnline: () => false,
      isVisible: () => false,
      isLoggedIn: () => true,
      refreshSession,
      reloadUser,
    });

    const resume = resumeSession();
    await vi.advanceTimersByTimeAsync(100);
    await resume;

    expect(refreshSession).not.toHaveBeenCalled();
    expect(reloadUser).not.toHaveBeenCalled();
  });

  it('debounces closely spaced resume events', async () => {
    vi.useFakeTimers();
    const refreshSession = vi.fn().mockResolvedValue(undefined);
    const reloadUser = vi.fn().mockResolvedValue(undefined);
    const resumeSession = createSessionResumer({
      isOnline: () => true,
      isVisible: () => true,
      isLoggedIn: () => true,
      refreshSession,
      reloadUser,
    });

    const firstResume = resumeSession();
    await vi.advanceTimersByTimeAsync(50);
    const secondResume = resumeSession();
    await vi.advanceTimersByTimeAsync(100);
    await Promise.all([firstResume, secondResume]);

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(reloadUser).toHaveBeenCalledOnce();
  });

  it('does not reload user data after the session expires', async () => {
    vi.useFakeTimers();
    let loggedIn = true;
    const reloadUser = vi.fn();
    const resumeSession = createSessionResumer({
      isOnline: () => true,
      isVisible: () => true,
      isLoggedIn: () => loggedIn,
      refreshSession: async () => {
        loggedIn = false;
      },
      reloadUser,
    });

    const resume = resumeSession();
    await vi.advanceTimersByTimeAsync(100);
    await resume;

    expect(reloadUser).not.toHaveBeenCalled();
  });
});
