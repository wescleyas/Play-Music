import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { youtubeShareFromSearch } from "@/lib/youtube-links";

const SHOWN_KEY = "device-prompt-shown";
const SAVED_KEY = "device-music-opened";

/** Once per app session, offer to jump straight into listening from the device. */
export function DeviceListenPrompt({ workspace }: { workspace: MusicWorkspace }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (workspace.modal === "link" || youtubeShareFromSearch(window.location.search)) return;
      // Songs opened once stay in the app, so returning visitors are not asked again.
      if (sessionStorage.getItem(SHOWN_KEY) || localStorage.getItem(SAVED_KEY)) return;
      sessionStorage.setItem(SHOWN_KEY, "1");
    } catch {
      return;
    }
    setOpen(true);
  }, []);
  useEffect(() => {
    if (workspace.modal === "link") setOpen(false);
  }, [workspace.modal]);
  function accept() {
    setOpen(false);
    try { localStorage.setItem(SAVED_KEY, "1"); } catch { /* storage blocked */ }
    workspace.openImport(true, undefined, "local");
    // Use the same native/browser picker as the import dialog.
    void workspace.chooseImportFolder();
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ouvir músicas do aparelho?</AlertDialogTitle>
          <AlertDialogDescription>
            Escolha a pasta com seus álbuns e comece a ouvir agora, e elas continuam aqui mesmo se atualizar a página. Nada é enviado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Agora não</AlertDialogCancel>
          <AlertDialogAction onClick={accept}>Sim, escolher pasta</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
