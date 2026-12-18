import { useMemo, useRef, useState } from "react";
import {
  FolderPlus,
  Music2,
  Search,
  ChevronDown,
  ChevronUp,
  Import,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  asAlbumFiles,
  groupByAlbumTag,
  stagedFolders,
  selectedFolderFiles,
} from "@/lib/folder-selection";
import { readAlbumTags } from "@/lib/album-tag";
import { folderName, songCount } from "@/lib/music";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { useProgressiveList } from "@/hooks/use-progressive-list";

/** Apply album names the user typed but did not save, so the import uses the edited name. */
function withDraftNames(files: File[], drafts: ReadonlyMap<string, string>) {
  const byFolder = new Map<string, File[]>();
  for (const file of files) {
    const folder = folderName(file);
    const group = byFolder.get(folder);
    if (group) group.push(file);
    else byFolder.set(folder, [file]);
  }
  return [...byFolder].flatMap(([folder, group]) => {
    const typed = drafts.get(folder)?.trim();
    return typed && typed !== folder ? asAlbumFiles(group, typed) : group;
  });
}

export function FolderImport({ workspace }: { workspace: MusicWorkspace }) {
  const [search, setSearch] = useState("");
  const [excluded, setExcluded] = useState(new Set<string>());
  const [expanded, setExpanded] = useState(new Set<string>());
  const fileInput = useRef<HTMLInputElement>(null);
  const [loose, setLoose] = useState<File[]>([]);
  const [albumName, setAlbumName] = useState("");
  // Names typed into an album's field count even if "Salvar" was not tapped before importing.
  const [drafts, setDrafts] = useState(new Map<string, string>());
  const folders = useMemo(() => stagedFolders(workspace.pendingFiles), [workspace.pendingFiles]);
  const selected = useMemo(
    () => selectedFolderFiles(workspace.pendingFiles, excluded),
    [workspace.pendingFiles, excluded],
  );
  const selectedAlbums = useMemo(() => folders.filter((folder) => !excluded.has(folder.name)).length, [folders, excluded]);
  const shown = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return folders.filter((folder) => folder.name.toLocaleLowerCase("pt-BR").includes(term));
  }, [folders, search]);
  const { count, sentinel } = useProgressiveList(shown.length, search, 30);
  const bytes = useMemo(() => selected.reduce((sum, file) => sum + file.size, 0), [selected]);
  const size =
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
      : `${Math.ceil(bytes / 1024)} KB`;
  // Songs without a folder path (picked one by one or dropped) get the album name the user types.
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  async function stageIncoming(files: File[]) {
    if (files.some((f) => f.webkitRelativePath)) {
      workspace.stageFolders(files);
      return;
    }
    if (!files.length) return;
    // Phones often can't pick folders: sort the picked songs into albums using their tags.
    setReading(true);
    setReadError("");
    try {
      const albums = await readAlbumTags(files);
      const { grouped, untagged } = groupByAlbumTag(files, albums);
      if (grouped.length) workspace.stageFolders(grouped);
      if (untagged.length) setLoose(untagged);
    } catch {
      setLoose(files);
      setReadError("Não foi possível identificar os álbuns. Informe o nome para continuar.");
    } finally {
      setReading(false);
    }
  }
  function toggle(name: string, checked: boolean) {
    setExcluded((previous) => {
      const next = new Set(previous);
      if (checked) next.delete(name);
      else next.add(name);
      return next;
    });
  }
  return (
    <div className="flex w-full min-w-0 max-w-full max-h-[calc(100dvh-10rem)] min-h-0 flex-col gap-4 overflow-x-hidden">
      <div className="min-h-0 w-full min-w-0 space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain pr-1">
        <p className="text-sm text-muted-foreground">
          {workspace.folderDestination === "cloud" ? "Destino: sua nuvem." : "Destino: este aparelho. Nada é enviado."}
        </p>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          <Button
            variant="outline"
            className="h-auto min-h-12 w-full min-w-0 whitespace-normal"
            disabled={workspace.choosingFolder}
            onClick={() => void workspace.chooseImportFolder()}
          >
            <FolderPlus />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {workspace.choosingFolder ? "Lendo pasta e subpastas…" : folders.length ? "Adicionar outra pasta" : "Escolher pasta com os álbuns"}
            </span>
          </Button>
          <Button
            variant="ghost"
            className="h-auto min-h-11 w-full min-w-0 whitespace-normal"
            disabled={reading}
            onClick={() => fileInput.current?.click()}
          >
            <Music2 />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {reading ? "Organizando álbuns…" : "Selecionar músicas"}
            </span>
          </Button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".mp3,.wav,.m4a,.ogg,.oga,.opus,.aac,.flac,audio/*"
            className="hidden"
            aria-label="Selecionar músicas para preparar importação"
            onChange={(event) => {
              void stageIncoming(Array.from(event.target.files || []));
              event.target.value = "";
            }}
          />
          {readError && <p role="alert" className="text-sm text-destructive">{readError}</p>}
          {loose.length > 0 && (
            <form
              className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-md border border-primary/40 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                workspace.stageFolders(asAlbumFiles(loose, albumName));
                setLoose([]);
                setAlbumName("");
              }}
            >
              <label className="text-sm font-medium" htmlFor="loose-album-name">
                Nome do álbum para {songCount(loose.length)} sem identificação
              </label>
              <Input
                id="loose-album-name"
                autoFocus
                placeholder="Ex.: Ao Vivo em Recife"
                value={albumName}
                onChange={(event) => setAlbumName(event.target.value)}
              />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:flex sm:justify-end">
                <Button type="button" variant="ghost" onClick={() => setLoose([])}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!albumName.trim()}>
                  Adicionar álbum
                </Button>
              </div>
            </form>
          )}
        </div>
        {folders.length > 0 ? (
          <>
            <div className={folders.length > 5 ? "relative" : "hidden"}>
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                aria-label="Buscar álbuns selecionados"
                placeholder="Buscar álbum"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between">
              <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  className="size-5 min-h-5!"
                  checked={
                    selectedAlbums === folders.length
                      ? true
                      : selectedAlbums > 0
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={(checked) =>
                    setExcluded(
                      checked === true ? new Set() : new Set(folders.map((folder) => folder.name)),
                    )
                  }
                />{" "}
                Todos os álbuns
              </label>
              <span className="shrink-0 text-xs text-muted-foreground">
                {selectedAlbums}/{folders.length}
              </span>
            </div>
            <div
              className="border-y border-border"
              onDragOver={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void stageIncoming(Array.from(event.dataTransfer.files));
              }}
            >
              {shown.slice(0, count).map((folder) => (
                <div key={folder.name} className="border-b border-border py-2 last:border-b-0">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1">
                    <label className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3">
                      <Checkbox
                        className="size-5 min-h-5! shrink-0"
                        checked={!excluded.has(folder.name)}
                        onCheckedChange={(checked) => toggle(folder.name, checked === true)}
                        aria-label={`Selecionar álbum ${folder.name}`}
                      />
                      <span className="min-w-0">
                        <span className="block break-all text-sm font-medium">{folder.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {songCount(folder.files.length)}
                        </span>
                      </span>
                    </label>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label={`Ver músicas de ${folder.name}`}
                      aria-expanded={expanded.has(folder.name)}
                      onClick={() =>
                        setExpanded((previous) => {
                          const next = new Set(previous);
                          if (next.has(folder.name)) next.delete(folder.name);
                          else next.add(folder.name);
                          return next;
                        })
                      }
                    >
                      {expanded.has(folder.name) ? <ChevronUp /> : <ChevronDown />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label={`Remover ${folder.name}`}
                      onClick={() => workspace.unstageFolder(folder.name)}
                    >
                      <X />
                    </Button>
                  </div>
                  {(
                    <form
                      key={folder.name}
                      className="flex min-w-0 gap-2 pb-2 pl-8"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const input = event.currentTarget.elements.namedItem("album") as HTMLInputElement;
                        const name = input.value.trim();
                        setDrafts((current) => {
                          const next = new Map(current);
                          next.delete(folder.name);
                          return next;
                        });
                        if (!name || name === folder.name) return;
                        workspace.unstageFolder(folder.name);
                        workspace.stageFolders(asAlbumFiles(folder.files, name));
                      }}
                    >
                      <Input
                        name="album"
                        defaultValue={folder.name}
                        onChange={(event) => {
                          const value = event.target.value;
                          setDrafts((current) => new Map(current).set(folder.name, value));
                        }}
                        className="min-w-0 flex-1"
                        aria-label={`Nome do álbum ${folder.name}`}
                        placeholder="Digite o nome do álbum"
                      />
                      <Button type="submit" size="sm" className="shrink-0">
                        Salvar
                      </Button>
                    </form>
                  )}
                  {expanded.has(folder.name) && (
                    <ul className="space-y-1 pb-2 pl-7 text-xs text-muted-foreground">
                      {folder.files.slice(0, 5).map((file, index) => (
                        <li key={index} className="break-all">
                          {file.name}
                        </li>
                      ))}
                      {folder.files.length > 5 && <li>+ {songCount(folder.files.length - 5)}</li>}
                    </ul>
                  )}
                </div>
              ))}
              <div ref={sentinel} className="h-px" aria-hidden="true" />
              {!shown.length && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum álbum encontrado
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">Nenhum álbum selecionado</p>
        )}
      </div>
      <div className="shrink-0 space-y-3 border-t border-border pt-3">
        {folders.length > 0 && (
          <p className="text-sm text-muted-foreground" role="status">
            {selectedAlbums} {selectedAlbums === 1 ? "álbum" : "álbuns"} ·{" "}
            {songCount(selected.length)} · {size}
          </p>
        )}
        <Button
          className="h-auto min-h-12 w-full min-w-0 whitespace-normal"
          disabled={!selected.length || !!workspace.library.busy || workspace.choosingFolder}
          onClick={() => void workspace.importFolders(withDraftNames(selected, drafts))}
        >
          <Import />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {workspace.folderDestination === "cloud" ? "Enviar para a nuvem" : "Importar"}
            {selectedAlbums ? ` ${selectedAlbums} ${selectedAlbums === 1 ? "álbum" : "álbuns"}` : ""}
          </span>
        </Button>
      </div>
    </div>
  );
}
