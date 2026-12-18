import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const SessionContext = createContext<{ user: User | null; ready: boolean }>({
  user: null,
  ready: false,
});
export const useMusicSession = () => useContext(SessionContext);
export function MusicSession({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();
  const owner = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = async () => {
      const version = ++generation;
      const { data, error } = await supabase.auth.getUser();
      let nextUser = data.user;
      // A dropped connection is not a sign-out: keep the saved session so the library stays open.
      if (!nextUser && error?.name === "AuthRetryableFetchError") {
        const { data: saved } = await supabase.auth.getSession();
        nextUser = saved.session?.user ?? null;
      }
      if (active && generation === version) {
        const nextOwner = nextUser?.id || null;
        if (owner.current !== nextOwner) {
          await queryClient.cancelQueries({ queryKey: ["music"] });
          if (!active || generation !== version) return;
          queryClient.removeQueries({ queryKey: ["music"] });
        }
        owner.current = nextOwner;
        setUser(nextUser);
        setReady(true);
      }
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      if (event === "SIGNED_OUT") {
        generation++;
        owner.current = null;
        setUser(null);
        setReady(true);
        void queryClient.cancelQueries();
        queryClient.clear();
      } else {
        void refresh();
      }
    });
    void refresh();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);
  const value = useMemo(() => ({ user, ready }), [user, ready]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
