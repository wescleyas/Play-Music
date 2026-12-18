import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MusicSession, useMusicSession } from "./music-session";

const auth = vi.hoisted(() => ({
  callback: undefined as ((event: string) => void) | undefined,
  getUser: vi.fn(),
  getSession: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: auth.getUser,
      getSession: auth.getSession,
      onAuthStateChange: (callback: (event: string) => void) => {
        auth.callback = callback;
        return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
      },
    },
  },
}));
afterEach(() => {
  vi.clearAllMocks();
  auth.callback = undefined;
});
function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MusicSession>{children}</MusicSession>
    </QueryClientProvider>
  );
  return { client, wrapper };
}

it("a delayed identity lookup cannot restore a user after sign-out", async () => {
  let resolve: ((value: unknown) => void) | undefined;
  auth.getUser.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const { wrapper } = setup();
  const hook = renderHook(useMusicSession, { wrapper });
  act(() => auth.callback?.("SIGNED_OUT"));
  await act(async () => resolve?.({ data: { user: { id: "previous-owner" } } }));
  expect(hook.result.current.user).toBeNull();
  expect(hook.result.current.ready).toBe(true);
});

it("profile-only identity updates preserve private music cache without global invalidation", async () => {
  auth.getUser.mockResolvedValue({ data: { user: { id: "owner", user_metadata: {} } } });
  const { client, wrapper } = setup();
  const hook = renderHook(useMusicSession, { wrapper });
  await waitFor(() => expect(hook.result.current.user?.id).toBe("owner"));
  client.setQueryData(["music", "owner"], { tracks: [{ id: "track" }] });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  auth.getUser.mockResolvedValue({
    data: { user: { id: "owner", user_metadata: { display_name: "Updated" } } },
  });
  await act(async () => auth.callback?.("USER_UPDATED"));
  expect(client.getQueryData(["music", "owner"])).toEqual({ tracks: [{ id: "track" }] });
  expect(invalidate).not.toHaveBeenCalled();
});

it("a network failure while checking the account keeps the saved session signed in", async () => {
  auth.getUser.mockResolvedValue({
    data: { user: null },
    error: { name: "AuthRetryableFetchError" },
  });
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner" } } } });
  const { wrapper } = setup();
  const hook = renderHook(useMusicSession, { wrapper });
  await waitFor(() => expect(hook.result.current.user?.id).toBe("owner"));
});

it("an expired or revoked session is still treated as signed out", async () => {
  auth.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthApiError" } });
  const { wrapper } = setup();
  const hook = renderHook(useMusicSession, { wrapper });
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  expect(hook.result.current.user).toBeNull();
  expect(auth.getSession).not.toHaveBeenCalled();
});
