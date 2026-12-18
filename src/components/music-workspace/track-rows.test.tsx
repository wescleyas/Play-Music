import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { TrackRows } from "./track-rows";

vi.mock("./browse-controls", () => ({ BrowseControls: () => null }));
vi.mock("@/lib/music-cloud", () => ({ downloadCloudTrack: vi.fn() }));
afterEach(cleanup);
function setup() {
  const play = vi.fn();
  const openRename = vi.fn();
  const rows = ["Primeiro", "Segundo"].map((title) => ({
    id: title,
    title,
    album_id: "links",
    artist: "",
    duration: 0,
    external_url: `https://example.com/${title}.mp3`,
    local: true,
  }));
  const workspace = {
    view: "links",
    selecting: false,
    player: { play },
    library: { index: { collectionById: new Map() } },
    openRename,
  } as unknown as MusicWorkspace;
  render(<TrackRows rows={rows} workspace={workspace} />);
  return { play, openRename };
}
it("selects a link on first tap and plays only on the second", () => {
  const { play } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Selecionar Primeiro" }));
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Reproduzir Primeiro" }));
  expect(play).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: "Primeiro" }),
    expect.any(Array),
  );
});
it("switching links selects the new link without starting playback", () => {
  const { play } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Primeiro" }));
  fireEvent.click(screen.getByRole("button", { name: "Segundo" }));
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Segundo" }));
  expect(play).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: "Segundo" }),
    expect.any(Array),
  );
});
it("requires a first selecting tap before opening a link's actions", () => {
  const { openRename } = setup();
  const options = screen.getByRole("button", { name: "Opções de Primeiro" });
  fireEvent.keyDown(options, { key: "Enter" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  fireEvent.keyDown(options, { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar link" }));
  expect(openRename).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "Primeiro" }));
});
