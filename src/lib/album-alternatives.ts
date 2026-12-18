/** Official places to listen to or buy an album when Sua Música has no matching CD. */
export type AlbumAlternative = { id: string; label: string; hint: string; url: string };

export function albumAlternatives(artist: string, title: string): AlbumAlternative[] {
  const term = `${artist.trim()} ${title.trim()}`.replace(/\s+/g, " ").trim();
  const q = encodeURIComponent(term);
  return [
    {
      id: "itunes",
      label: "Comprar MP3 no iTunes",
      hint: "Download legal e permanente",
      url: `https://music.apple.com/br/search?term=${q}`,
    },
    {
      id: "amazon",
      label: "Comprar na Amazon Music",
      hint: "Download legal e permanente",
      url: `https://www.amazon.com.br/s?k=${q}&i=digital-music`,
    },
    {
      id: "youtube",
      label: "Ouvir no YouTube Music",
      hint: "Grátis; copie o link e adicione no Music Online",
      url: `https://music.youtube.com/search?q=${q}`,
    },
    {
      id: "spotify",
      label: "Ouvir offline no Spotify",
      hint: "Baixar no app requer Premium",
      url: `https://open.spotify.com/search/${q}`,
    },
    {
      id: "deezer",
      label: "Ouvir offline no Deezer",
      hint: "Baixar no app requer plano pago",
      url: `https://www.deezer.com/search/${q}/album`,
    },
  ];
}
