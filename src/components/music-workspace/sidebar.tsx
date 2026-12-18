import { Headphones, Library, Info, Link2, Cloud, UserRound, Disc3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";

export function MusicSidebar({ workspace }: { workspace: MusicWorkspace }) {
  const { user, ready, library, view, navigate, safely, setAccount } = workspace;
  return (
    <aside className="music-sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Headphones size={23} />
        </div>
        <span>
          Music<span className="text-primary">Online</span>
          <small>SEU UNIVERSO SONORO</small>
        </span>
      </div>
      <p className="nav-caption">SUA COLEÇÃO</p>
      <nav className="space-y-1" aria-label="Navegação principal">
        {(
          [
            { id: "library", label: "Biblioteca", icon: Library },
            { id: "albums", label: "Álbuns", icon: Disc3 },
            { id: "links", label: "Links", icon: Link2 },
            { id: "about", label: "Sobre", icon: Info },
          ] as const
        ).map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            className={`nav-item ${view === item.id ? "nav-active" : ""}`}
            aria-current={view === item.id ? "page" : undefined}
            onClick={() => navigate(item.id)}
          >
            <item.icon size={19} />
            {item.label}
            {view === item.id && <span className="nav-dot" />}
          </Button>
        ))}
      </nav>
      <div className="sidebar-bottom" aria-busy={!ready}>
        {!ready ? <div aria-hidden="true" className="h-24 animate-pulse rounded-md bg-muted" /> : <>
        <div className="flex items-center gap-3">
          <Cloud className={user ? "text-primary" : "text-muted-foreground"} size={19} />
          <div>
            <p className="text-sm font-medium">
              {user ? "Sua coleção na nuvem" : "Leve sua música com você"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {user ? "Biblioteca privada" : "Em qualquer dispositivo"}
            </p>
          </div>
        </div>
        <Button
          variant={user ? "outline" : "default"}
          className="w-full mt-4"
          onClick={() => (user ? void safely(library.syncLocal) : setAccount(true))}
          disabled={user ? !library.hasLocal || !!library.busy : false}
        >
          {user ? (
            <>
              <Cloud />
              Salvar arquivos locais
            </>
          ) : (
            <>
              <UserRound />
              Entrar na minha conta
            </>
          )}
        </Button>
        </>}
      </div>
      <div className="sidebar-foot">
        <span className="status-dot" />
        {user ? "Conectado à sua conta" : "Modo local"}
        <span className="ml-auto text-muted-foreground text-xs">v1.0</span>
      </div>
    </aside>
  );
}
