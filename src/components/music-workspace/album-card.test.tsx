import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { AlbumCard } from "./album-card";

vi.mock("@/lib/music-cloud", () => ({ downloadCloudAlbum: vi.fn() }));
afterEach(cleanup);

function setup() {
  const setSelected = vi.fn();
  const openRename = vi.fn();
  const workspace = {
    user: null,
    library: { index: { tracksByCollection: new Map() }, tracks: [], collections: [], albumCovers: {}, trackCovers: {} },
    player: {}, setSelected, openRename,
  } as unknown as MusicWorkspace;
  function Albums() {
    const [highlight, setHighlight] = useState<string | null>(null);
    return <>{["Primeiro", "Segundo"].map((name, index) => (
      <AlbumCard key={name} collection={{ id: name, name, kind: "album", local: true }}
        index={index} workspace={workspace} highlighted={highlight === name}
        onHighlight={() => setHighlight(name)} />
    ))}</>;
  }
  render(<Albums />);
  return { setSelected, openRename };
}

it("first tap selects an album and only the next tap opens it", () => {
  const { setSelected } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Selecionar Primeiro" }));
  expect(setSelected).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Abrir Primeiro" }));
  expect(setSelected).toHaveBeenCalledExactlyOnceWith("Primeiro");
});

it("tapping another album selects it instead of opening it", () => {
  const { setSelected } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Primeiro" }));
  fireEvent.click(screen.getByRole("button", { name: "Segundo" }));
  expect(setSelected).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Segundo" }));
  expect(setSelected).toHaveBeenCalledExactlyOnceWith("Segundo");
});

it("quick actions select an unselected album before allowing its menu to open", () => {
  const { setSelected, openRename } = setup();
  const options = screen.getByRole("button", { name: "Opções de Primeiro" });
  fireEvent.keyDown(options, { key: "Enter" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(setSelected).not.toHaveBeenCalled();
  fireEvent.keyDown(options, { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: "Renomear" }));
  expect(openRename).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "Primeiro" }));
});