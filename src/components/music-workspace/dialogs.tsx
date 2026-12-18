import {
  Plus,
  Trash2,
  LoaderCircle,
  X,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { songCount } from "@/lib/music";
import { lazy, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
const FolderImport = lazy(() => import("./folder-import").then((m) => ({ default: m.FolderImport })));
const PlaybackQueue = lazy(() => import("./playback-queue").then((m) => ({ default: m.PlaybackQueue })));

export function MusicWorkspaceDialogs({ workspace }: { workspace: MusicWorkspace }) {
  const {
    user,
    library,
    player,
    modal,
    setModal,
    name,
    setName,
    url,
    setUrl,
    submitting,
    submitModal,
    confirm,
    setConfirm,
    safely,
    pendingFiles,
    rename,
    setRename,
    renameValue,
    setRenameValue,
    renameUrl,
    setRenameUrl,
    renameBusy,
    submitRename,
  } = workspace;
  return (
    <>
      <Dialog
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) setModal(null);
        }}
      >
        <DialogContent
          className={
            modal === "queue"
              ? "queue-dialog max-w-2xl"
              : modal === "folders"
                ? "max-w-lg max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none max-sm:p-4 gap-4 overflow-x-hidden min-w-0"
                : "max-w-md"
          }
        >
          <DialogHeader>
            <DialogTitle>
              {modal === "queue"
                ? "Fila de reprodução"
                : modal === "link"
                  ? "Adicionar link"
                  : modal === "folders"
                    ? workspace.folderDestination === "cloud"
                      ? "Importar para a nuvem"
                      : "Importar do Dispositivo Local"
                    : "Criar playlist"}
            </DialogTitle>
            <DialogDescription>
              {modal === "queue"
                ? `${songCount(player.queue.length)} na fila`
                : modal === "link"
                  ? "YouTube ou link direto de áudio HTTPS."
                  : modal === "folders"
                    ? pendingFiles.length
                      ? `${songCount(pendingFiles.length)} disponíve${pendingFiles.length === 1 ? "l" : "is"}`
                      : "Escolha seus álbuns"
                    : user
                      ? "Uma playlist só sua, salva na nuvem."
                      : "Uma playlist só sua, local."}
            </DialogDescription>
          </DialogHeader>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          {modal === "folders" ? (
            <FolderImport workspace={workspace} />
          ) : modal === "queue" ? (
            <PlaybackQueue workspace={workspace} />
          ) : (
            <form onSubmit={submitModal} className="space-y-4" aria-busy={submitting}>
              <label className="block text-sm">
                {modal === "link" ? "Título da música" : "Nome da playlist"}
                <Input
                  className="mt-2"
                  autoFocus
                  autoComplete="off"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    modal === "link" ? "Minha música favorita" : "Ex.: No caminho de casa"
                  }
                />
              </label>
              {modal === "link" && (
                <label className="block text-sm">
                  Link
                  <Input
                    className="mt-2"
                    required
                    type="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=…"
                  />
                </label>
              )}
              <Button type="submit" className="w-full" disabled={submitting || !name.trim()}>
                {submitting ? <LoaderCircle className="animate-spin" /> : <Plus />}
                {submitting
                  ? "Salvando…"
                  : modal === "link"
                    ? "Adicionar à biblioteca"
                    : "Criar playlist"}
              </Button>
            </form>
          )}
          </Suspense>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!rename}
        onOpenChange={(open) => {
          if (!open && !renameBusy) setRename(null);
        }}
      >
        <DialogContent
          className={
            rename && "name" in rename && rename.kind === "album"
              ? "max-w-sm top-[40%] max-h-[calc(80dvh-2rem)]"
              : "max-w-sm"
          }
        >
          <DialogHeader>
            <DialogTitle>
              {rename && !("name" in rename) ? "Editar" : "Renomear"}{" "}
              {rename && "name" in rename
                ? rename.kind === "playlist"
                  ? "playlist"
                  : "álbum"
                : "link"}
            </DialogTitle>
            <DialogDescription>
              {rename && !("name" in rename)
                ? "Título e endereço do link."
                : "Atualize o nome na sua biblioteca."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitRename} className="space-y-4" aria-busy={renameBusy}>
            <label className="block text-sm">
              Novo nome
              <Input
                autoFocus
                required
                className="mt-2"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
            </label>
            {rename && !("name" in rename) && (
              <label className="block text-sm">
                URL do link
                <Input
                  className="mt-2"
                  type="url"
                  required
                  value={renameUrl}
                  onChange={(event) => setRenameUrl(event.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={renameBusy}
                />
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={renameBusy}
                onClick={() => setRename(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={renameBusy || !renameValue.trim()}>
                {renameBusy ? <LoaderCircle className="animate-spin" /> : <Pencil />}
                {rename && !("name" in rename) ? "Salvar link" : "Salvar nome"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!confirm}
        onOpenChange={(v) => {
          if (!v) setConfirm(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogDescription>
              Esta ação remove o item da sua biblioteca e não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirm) void safely(confirm.action, "Item excluído");
                setConfirm(null);
              }}
            >
              <Trash2 />
              Excluir
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
