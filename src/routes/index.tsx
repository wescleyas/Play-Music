import { createFileRoute } from "@tanstack/react-router";
import MusicLibrary from "@/components/music-library";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Music Online — Sua biblioteca, seu ritmo" },
      {
        name: "description",
        content: "Sua coleção de músicas MP3, álbuns e links favoritos em um só lugar.",
      },
      { property: "og:title", content: "Music Online — Sua biblioteca, seu ritmo" },
      {
        property: "og:description",
        content: "Uma biblioteca pessoal para suas músicas e álbuns.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexComponent,
});

function IndexComponent() {
  return <MusicLibrary />;
}
