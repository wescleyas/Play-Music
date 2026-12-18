import {
  ImagePlus,
  Headphones,
  LogOut,
  UserRound,
  Link2,
  Folder,
  Globe,
  EllipsisVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { useTheme } from "@/hooks/use-theme";
import { Sun, Moon, FolderSync } from "lucide-react";

export function MusicTopbar({ workspace }: { workspace: MusicWorkspace }) {
  const { user, ready, setAccount, logout } = workspace;
  const theme = useTheme();
  return (
    <header className="topbar">
      <div className="mobile-brand min-w-0">
        <Headphones className="shrink-0 text-primary" />
        <strong className="truncate">Music Online</strong>
      </div>
      <div className="topbar-context hidden md:flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Sua coleção, do seu jeito</span>
      </div>
      <div className="topbar-tools ml-auto flex shrink-0 items-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label="Ações rápidas" title="Ações rápidas">
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => workspace.setCatalogOpen(true)}>
              <Globe />
              Pesquisar lançamentos
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => workspace.showModal("link")}>
              <Link2 />
              Adicionar link
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => workspace.openCoverFor(null)}>
              <ImagePlus />
              Revisar capas dos álbuns
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!!workspace.library.busy}
              onSelect={() =>
                user ? workspace.openImport(true, undefined, "cloud") : setAccount(true)
              }
            >
              <Folder />
              Importar para a nuvem
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!!workspace.library.busy} onSelect={() => workspace.openImport(true, undefined, "local")}>
              <FolderSync />
              Importar do Aparelho
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={theme.toggle}>
              {theme.light ? <Moon /> : <Sun />}
              {theme.light ? "Tema escuro" : "Tema claro"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {user ? (
              <>
                <DropdownMenuItem disabled={!ready} onSelect={() => setAccount(true)}>
                  <UserRound />
                  Meu perfil
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!ready} onSelect={() => void logout()}>
                  <LogOut />
                  Sair
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem disabled={!ready} onSelect={() => setAccount(true)}>
                <UserRound />
                Entrar
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
