# Plano: tocar músicas direto das pastas do aparelho (computador e Android)

## O que muda para você

- **Novo botão "Conectar pasta de músicas"** em Ações rápidas. Você escolhe uma ou mais pastas e o aplicativo mostra os álbuns delas, sem copiar nenhum arquivo.
- **Cada subpasta vira um álbum**, igual à importação de hoje. Capa, artista e título vêm das próprias músicas.
- **Botão "Atualizar pastas"**: encontra músicas novas e tira da lista as que você apagou do aparelho.
- **Remover uma pasta do aplicativo** só tira da lista. Os arquivos no aparelho nunca são apagados.
- **Funciona sem internet**, porque as músicas já estão no aparelho.
- **Enviar para a nuvem** continua funcionando com esses álbuns; o envio lê o arquivo da pasta na hora.
- **A tela de armazenamento** mostra esses álbuns como "Na pasta do aparelho", sem ocupar espaço extra.
- **Os álbuns já importados** continuam funcionando como hoje, até você removê-los.

## No computador (Chrome ou Edge)

- O aplicativo lembra as pastas escolhidas.
- Ao abrir o aplicativo de novo, o navegador pode pedir permissão outra vez. Aparece um aviso "Permitir acesso às pastas" com um toque para liberar.
- Em navegadores que não permitem isso (Firefox, Safari e navegadores de celular), o botão não aparece e a importação atual continua disponível.
- Observação: dentro da visualização do editor o navegador bloqueia a escolha de pastas. O teste precisa ser feito no site publicado ou em nova aba.

## No aplicativo Android

- Na primeira vez, o Android pede permissão para acessar as músicas do aparelho.
- O aplicativo lista as pastas que têm músicas e você marca quais quer mostrar.
- As músicas tocam direto do aparelho, também com a tela desligada e no Android Auto.
- Você precisará gerar o aplicativo de novo no Android Studio (`npx cap sync android` e rodar).
- Também corrijo o endereço do site que o aplicativo Android abre: hoje ele aponta para o site do projeto original, e não para o seu site publicado.

## Detalhes técnicos

- **Pure helpers** `src/lib/folder-library.ts`: group scanned entries into albums by immediate subfolder, diff a rescan (added/removed/unchanged by relative path + size + lastModified), stable track IDs derived from folder ID + relative path. Unit tests for grouping, rescan diff and ID stability.
- **Device storage**: `device-library.ts` gets IndexedDB v3 with a `folders` store holding folder roots (desktop: `FileSystemDirectoryHandle`, structured-cloneable; Android: folder key). `StoredTrack` gains optional `source: { kind: "folder"; folderId; path } | { kind: "android"; uri }`; such tracks store no bytes in `files`.
- **Desktop adapter** `src/lib/folder-access.ts`: `showDirectoryPicker({ mode: "read" })`, recursive MP3 walk, `queryPermission`/`requestPermission` (request only from a user gesture). Files are resolved lazily on play via `getFile()` and turned into object URLs tracked by the existing URL-ownership logic. Metadata is read with the existing worker.
- **Android plugin**: new local Capacitor plugin `capacitor-local-music` (same pattern as `capacitor-android-auto`): requests `READ_MEDIA_AUDIO` (API 33+) / `READ_EXTERNAL_STORAGE` (older), queries `MediaStore.Audio` for folders and tracks (title, artist, album, duration, content URI, album ID). The web player plays through Capacitor's local content bridge (`Capacitor.convertFileSrc`), so playback stays in the existing Audio engine and native media session. Web wrapper `src/lib/local-music.ts` no-ops in browsers.
- **Library hook**: `use-music-library.ts` restores folder tracks with `local: true` plus `source`, skips byte saving for them, and resolves the play URL on demand; the deferred device-save never writes bytes for folder tracks. Deletion paths for folder albums only remove metadata.
- **Capacitor config**: `server.url` updated to the published URL.
- **AGENTS.md**: add one rule for folder-backed device tracks (reference, not copy).
- **Not verifiable here**: Android permissions/playback and the desktop permission prompt across restarts need a real device/browser; browser tests cover the pure helpers and the unsupported-browser fallback.
