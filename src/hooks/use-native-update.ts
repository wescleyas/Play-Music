import { useEffect } from "react";
import { toast } from "sonner";
import { checkNativeUpdate, nativeUpdater } from "@/lib/native-update";

const TOAST = "native-update";
const MIN_INTERVAL = 10 * 60 * 1000;

/** Android app: offers a newer installer; the owner decides when to install it. */
export function useNativeUpdate() {
  useEffect(() => {
    let disposed = false;
    let checking = false;
    let installing = false;
    let offered = 0;
    let lastAttempt = -Infinity;
    const check = async () => {
      if (disposed || checking || installing || !navigator.onLine) return;
      if (document.visibilityState !== "visible" || Date.now() - lastAttempt < MIN_INTERVAL) return;
      checking = true;
      lastAttempt = Date.now();
      try {
        const updater = await nativeUpdater();
        if (!updater) return;
        const { update } = await checkNativeUpdate(updater);
        if (!update || disposed || offered === update.versionCode) return;
        offered = update.versionCode;
        toast("Nova versão do aplicativo disponível", {
          id: TOAST,
          description: `Versão ${update.versionName}. Suas músicas e sua conta continuam no aparelho.`,
          duration: Infinity,
          action: {
            label: "Atualizar",
            onClick: () => {
              installing = true;
              toast.loading("Baixando a atualização…", { id: TOAST, description: undefined, action: undefined, duration: Infinity });
              updater.installUpdate({ url: update.url, sha256: update.sha256 }).then(
                () => toast.success("Confirme a instalação na tela do Android.", { id: TOAST, duration: 8000 }),
                (error: unknown) => {
                  offered = 0;
                  lastAttempt = -Infinity;
                  toast.error(
                    error instanceof Error && error.message
                      ? error.message
                      : "Não foi possível baixar a atualização. Tente novamente.",
                    { id: TOAST, duration: 8000 },
                  );
                },
              ).finally(() => { installing = false; });
            },
          },
        });
      } catch {
        // Old installations and network failures keep the installed version; retry later.
      } finally {
        checking = false;
      }
    };
    const run = () => void check();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    run();
    return () => {
      disposed = true;
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
}
