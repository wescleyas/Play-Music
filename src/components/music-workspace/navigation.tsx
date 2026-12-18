import { Library, Info, Link2, Disc3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";

export function MusicMobileNavigation({ workspace }: { workspace: MusicWorkspace }) {
  const { view, navigate } = workspace;
  return (
    <nav className="mobile-nav" aria-label="Navegação principal">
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
          className={view === item.id ? "text-primary" : "text-muted-foreground"}
          aria-current={view === item.id ? "page" : undefined}
          onClick={() => navigate(item.id)}
        >
          <span className="nav-icon-pill" aria-hidden="true">
            <item.icon size={19} />
          </span>
          <span>{item.label}</span>
        </Button>
      ))}
    </nav>
  );
}
