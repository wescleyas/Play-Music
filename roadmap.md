# Music Online

- [x] Strengthen automatic published web updates in the installed Android shell: online/foreground/hourly worker checks, throttling, failure recovery and teardown; never force a playback/import reload.
- [ ] Direct-APK native updates (owner chose APK): in-app offer from the published manifest, checksum-verified download, system installer confirmation, stable signing key kept in the owner's private Files. Three tests pass; installing over the top needs verification on a physical phone.

- [ ] Correct Android parent-folder importing through the native document-tree picker; verify recursive Music album grouping, cancellation, failures and device persistence. Physical Android verification requires an updated native installation and a phone.

- [x] Make the player close glyph discreet and separate from transport, remove the video/control gap, and allow direct selection within the official YouTube playlist. Four tests pass; real local link creation received 14 official playlist entries, selecting video 3 read back index 2 without replacing the link; 320/390/1280px layouts have zero gap, no overflow or runtime errors. Titles are supplied progressively by the official player; actual playback is blocked here by YouTube's bot sign-in requirement.

- [x] Give album titles more space with compact actions, rename cloud save, and expand the link viewer with a discreet top-right hide control. Seven targeted tests pass; real local import/rename confirms Fernandinha fits at 320/390/1280px, real link creation/show/hide preserves playback identity without runtime errors or horizontal overflow. Actual YouTube video rendered on desktop; physical-phone presentation remains unverified.

- [x] Refine album/link menus beside titles, group desktop account actions, allow independent Links collection artwork, and display the current YouTube playlist track title. 26 tests pass; real local link creation, general artwork save/close/reload and 1280/390/320px layouts verified without runtime errors. Current title verified through a controlled official iframe protocol; unrestricted real YouTube playlist playback remains unverified.

- [x] Isolate external-link covers from shared album artwork and scope cover review to exactly one link; 40 tests pass. Two real links tested: searched/replaced Samyra Show, Xand Avião stayed unchanged; distinct saved image bytes restored after reload and the saved-cover editor reopened without runtime errors.

- [x] Automatically resolve and persist covers for newly saved links without blocking creation or overriding manual covers; 35 tests pass. Real YouTube thumbnail saved automatically, reload restored it, and manual catalog replacement persisted on reload at desktop/390px with no runtime errors. Unavailable/private metadata and offline saves may remain without a cover.

- [x] Show external links as album-style cover cards, reusing individual device covers and existing selection/playback/actions; five tests pass. Real searches for three artists, preview/save/close and cover restoration after reload verified at 1280/390/320px without overflow or runtime errors.

- [x] Expand release results to seven, hide the Links storage filter and show saved local/cloud links together, rename device quick action, and add individual searchable link covers with device persistence. Real Samyra Show search, preview/save/close and reload persistence verified; 53 targeted tests pass. Covers stay on this device, with cloud-link keys scoped by owner.

- [x] Allow cover searches/downloads on mobile data; 24 real artist choices and confirmed cover save verified with cellular simulation. Playlist next/previous commands keep the same embed/link; 69 tests pass, including media-session skips and watch links with playlist context. Official iframe protocol tested with a controlled frame; physical mobile/car and unrestricted real YouTube playback remain unverified.

- [x] Integrate official external-video transport, progress, volume, repeat and sleep into main/now-playing/queue controls; enlarge video above player at 1280/390/320px, with no overflow or overlap. Browser commands verified using controlled iframe protocol; real YouTube loads but requests bot sign-in, so actual playback remains unverified. Media sessions disable relative seek and car session reserves track-skip slots.
- [ ] Verify updated Android Auto/Bluetooth controls on a physical car/device; blocked on hardware and installation of the updated native package. Car presentation is system-controlled.

- [x] Optimize pre-read local album filtering and simplify/rename import dialog; real folder re-selection skips stored albums without metadata scanning. Loose files still require album-tag identification.
- [x] Add editable artist cover search with preview and confirmed persistent replacement; 24 real Coldplay choices, save/reload and mobile layout verified without runtime errors.
- [x] Verify automatic advance for device/offline/cloud/direct audio/YouTube events in tests; real two-song automatic advance verified in browser. Next device audio warms through bounded existing cache.
- [ ] Verify physical-phone screen-lock transitions; blocked on access to an Android device. Browser hidden-page tests cannot prove OS background behavior; official YouTube background restrictions remain.
- [x] Review workspace presentation and refine import and album-cover flows; preserve existing library, queue, storage and navigation rather than replace the whole app.

- [x] Remove duplicate offline download feedback and accelerate durable copies with downstream/memory-tuned concurrency, small completion-order bounded commits, concurrent cached artwork and batched progress. 43 targeted tests pass (including retry/storage failure/backpressure); real test-account 12-song download persists after reload and plays offline, one panel at desktop/390px without overflow/runtime errors; temporary cloud album removed. Physical-phone speed gain remains unmeasured.

- [x] Simplify artist search to found releases with one YouTube Music action; remove free-download UI and provider warnings; receive validated PWA/native shares and clipboard returns into the existing form. Verified real Captive Portal search, direct YouTube Music URL, return form, shared title/URL, confirmed local save after reload, and 390px layout; 76 distinct targeted tests pass. Android share activity requires an updated installation and physical-device verification; ordinary tabs cannot intercept YouTube sharing. Local links remain visible in Library; the existing cloud-only Links view is unchanged.

- [x] Review current performance across loading, state, playback, cloud reads, storage and catalog; baseline: 194 tests pass, real visitor vitals and published assets measured, 120 valid MP3s staged/opened with a temporary test account at desktop/mobile sizes.
- [x] Apply measured performance improvements: metadata-first device hydration, incremental atomic saves with v3 migration, bounded transfers/audio URLs, cached deletions, stable artwork identities, batched enrichment, lazy optional screens, independent catalog results and incremental ZIPs; verify local/cloud/offline flows at 320/390/1280px. Published visitor percentiles require publication and new readings; physical Android remains unmeasured.

- [x] Enable multi-root device folder selection and shared bounded scanning/tag reads; 39 tests cover interleaved roots, shared limits, duplicate protection and one Android folder query. Browser verified 24 real MP3s across three selected roots, immediate reload persistence and playback without runtime errors; layouts checked at 320/390/1280px. Physical Android speed remains unmeasured.

- [x] Speed up device folder scanning and indexing; close folder selection when reading starts. Checked desktop connect/refresh, Android folder/track queries, saved-folder reopening, folder/file staging, device/cloud imports, catalog handoff and workspace background feedback in code; no server/database functions scan device folders. Browser verified 120 real MP3s across four folders, navigation with selection closed, immediate reload/playback, exactly one new track on refresh and no overflow at 390/1280px. Native Android requires an updated package and physical-device verification; no device speed claim.

- [x] Refine playback queue with a single current-track section, transport controls, compact upcoming actions and collapsed previous songs; 27 tests passed. Real MP3 import, pause/resume, next, replay history and removal verified at 320/390/1280px without overflow or runtime errors. External link queue uses the official video embed and hides unsupported audio controls; third-party video playback availability and physical-phone behavior not verified.

- [x] Improve empty-library importing, saved-file/retry progress, consistent album covers and spacing, touch targets, and recoverable playback feedback; 38 tests passed, real MP3 imported from the visible action, playback failure recovered through retry, reload/offline playback verified, and 320/390/1280px album layouts had no overflow or runtime errors. Cloud retry covered by tests; real phone suspension not verified.

- [x] Keep all cloud import/sync entry points retrying through connection failures with manual cancellation and owner guards; 39 tests pass, real test-account upload recovered while navigating, read back after reload, and mobile cancellation preserved saved music. Temporary albums removed. Minimized-app resume covered by visibility-event test; real OS suspension, closing and reload cannot retain an active web upload.

- [x] Fix cloud folder import clipping on phones and remove the shared header search from Library, Albums, album details, Links and About; signed-in staged MP3 selection verified at 320/390/1280px with long names, complete button text and no visible overflow or runtime errors. Dedicated catalog, cover-review and staged-album searches remain inside their dialogs.

- [x] Replace horizontal three-dot icons throughout the app and align album song counts/storage on one full-width row; six interaction tests passed, populated grid/list views verified at 320/390/1280px and album menu opened without runtime errors.

- [x] Require selection before external-link playback/actions and edit title plus URL; 36 tests passed. Browser verified first-tap selection, second-tap playback, invalid URL rejection, immediate local persistence and signed-in cloud readback after reload, mobile editing without overflow, and cleanup of temporary cloud links. Title-only edits preserve playback; changed playing URLs stop the old source.

- [x] Simplify mobile folder import with album checkboxes, search, file previews, clear totals and a staged MP3-file fallback; 26 tests passed, browser verified four songs from two selected albums (third excluded), reload persistence, offline playback controls, staged-file confirmation, and 320/390/1280px layouts with a visible import footer and no overflow/runtime errors. Native phone picker appearance remains controlled by the operating system.

- [ ] Implement recent-release discovery, authorized ZIP extraction, short-lived caching and safe streamed delivery for the promotional CD portal; blocked on the user's chosen portal, verification of its automation/distribution permissions, and confirmation of a provisional custom request limiter. Preserve existing blocSonic-only in-app download permissions until an authorized source is explicitly approved.

- [x] Separate authorized free releases from listening/metadata results and add Enough Records releases and official label links; 20 tests passed, real Captive Portal search verified both groups, licensed MP3 files confirmed, desktop/mobile checked without overflow or runtime errors. Spotify and MusicBrainz were temporarily unavailable; other sources continued working.

- [x] Prevent duplicate whole-album imports, uploads and offline downloads; tests cover blocking and incomplete retries, and signed-in browser checks verified blocked actions, repeated import rejection, durable offline download and test cleanup.

- [x] Gate album opening and quick actions behind a first selecting tap; three interaction tests passed and real local import verified in grid/list on desktop/mobile without runtime errors.

- [x] Activate the requested performance, design-trends and bug-fixing skills in the workspace; all three activations confirmed and skills load on relevant requests.

- [x] Add owner-scoped cloud storage usage with album sizes and honest unavailable-capacity feedback; verified real account totals on desktop/mobile.
- [x] Simplify Quick Actions to Importar pasta with device/cloud destination selection; verified both imports, reload persistence, cloud-only accounting and test cleanup; 114 tests passed and About updated.

- [x] Show per-album queued/downloading/saving/success/failure progress and retry without losing saved songs.
- [x] Verify mixed success/failure, durable counts, retry, reload/offline playback and desktop/mobile feedback; 109 tests passed and About updated.

- [x] Add visible-album selection and bulk offline download with one bounded transfer queue, saved-track skipping and durable device batches.
- [x] Verify two albums/14 songs with six concurrent transfers, persistence after reload, offline playback, retry/storage failure tests and mobile selection; update About.

- [x] Optimize local-to-cloud album saving with bounded parallel uploads, incremental confirmed saves and no full-library reload.
- [x] Verify six concurrent uploads, three writes for 25 tracks, zero full-library reads, persistence after reload and playback; test failure recovery and update About.

- [x] Add a cover-review screen with missing/all filters, image preview and replace/save actions.
- [x] Persist chosen covers on the device or owner-scoped cloud album and preserve them over automatic/embedded artwork.
- [x] Verify local/offline and signed-in cloud persistence after reload, cancellation and mobile presentation; 95 tests passed.

- [x] Preserve embedded covers and automatically resolve missing artwork on library opening, with strict album/artist matching and device/cloud persistence; unidentified artists remain unmatched.
- [x] Set sleep timer to 50 minutes and refine About.
- [x] Verify 90 tests, real catalog artwork lookup, cloud persistence after reload, timer activation and desktop/mobile About presentation.

- [x] Resolve “Baixar CD” to the matching Sua Música album page, without guessing links or downloading third-party audio.
- [x] Verify exact matches and unavailable-result behavior with 21 tests and the desktop/mobile catalog UI; Diamante opens its exact artist-owned page.

- [x] Broaden discovery across Apple Music, MusicBrainz and licensed blocSonic releases, preserving authorized download restrictions.
- [x] Verify “wesley” finds Wesley Safadão and three albums, artist selection and mobile presentation.

- [x] Improve partial artist search, prioritize exact matches, and separate artist choices; verified real partial/short searches and empty states on desktop/mobile.

- [x] Add artist search for the three latest licensed releases available in the blocSonic Internet Archive catalog.
- [x] Add album ZIP download and explicit cloud import, with source/license attribution.
- [x] Verify real searches, a seven-file album ZIP, six cloud tracks after reload, and mobile presentation; 49 tests passed.

- [x] Add explicit local-only files/folders while signed in; compact header icons and table sorting/selection; rename device labels to Local.
- [x] Verify no cloud writes during local listening and compact controls in guest/signed-in use at 320, 390 and 1280 px; 35 tests passed.

- [x] Add sorting, device/cloud filters, multi-song actions and explicit import progress; remove duplicated album grid from Library.
- [x] Verify filtering, selection, playlist bulk actions and playback on desktop/mobile and with a signed-in library; test saved versus processed import counters (34 tests passed).

- [x] Biblioteca compacta para celular, álbuns e importação de pastas MP3.
- [x] Reprodução, busca, fila, playlists e links YouTube.
- [x] Contas com perfil e armazenamento privado entre dispositivos.
- [x] Verificação de reprodução local, playlists, links e layout.
- [x] Verificar persistência autenticada de importações e nomes após recarregar, com limpeza dos itens de teste.
- [x] Dividir a tela principal em partes menores, preservando aparência e comportamento.
- [x] Refinar hierarquia, contraste, navegação e controles em todas as telas.
- [x] Melhorar formulários, mensagens e conforto de uso no celular sem alterar funcionalidades.
- [x] Verificar os fluxos locais e a apresentação em celular e computador.
- [x] Salvar o rascunho deploy-prep e confirmar o selo oculto pela configuração oficial.
- [x] Permitir renomear pastas e links externos.
- [x] Permitir acumular várias pastas antes de importar juntas; seleção simultânea depende do navegador.
- [x] Permitir fechar o player e reabri-lo ao reproduzir uma música.
- [x] Acelerar importações locais e na nuvem, preservando álbuns e progresso; verificar oito faixas e persistência após recarregar.
- [x] Confirmar que o ícone Editar com Lovable está oculto.
- [x] Otimizar carregamento inicial e verificar consultas paralelas e importações.
- [x] Isolar progresso de reprodução e indexar biblioteca, preservando busca e playlists.
- [x] Reduzir consultas de pequenas edições e proteger transições de conta e links temporários.
- [x] Liberar recursos locais e otimizar imagem; verificar 22 testes e fluxos locais, na nuvem e em celular.
- [x] Revisar toda a interface e refinar hierarquia, estados, formulários e controles sem mudar funcionalidades.
- [x] Verificar a interface refinada em 320, 390, 768, 820 e 1280 px; validar reprodução, fila, playlists, perfil e importação na nuvem, com 22 testes aprovados.
- [x] Acelerar leitura e uploads, reduzir gravações repetidas e manter a navegação disponível durante importações.
- [x] Verificar doze MP3 locais e na nuvem durante navegação em celular e computador; confirmar metadados, reprodução, três gravações para doze arquivos, persistência e limpeza.
- [x] Remover a seção A sua trilha sonora, referências de imagem e estilos sem uso, preservando reprodução e importação.
- [x] Confirmar ausência de rotas duplicadas, remover atalhos redundantes, ajustar escopo da busca e verificar quatro vistas em 320, 390 e 1280 px; 26 testes aprovados.
- [x] Android Auto: álbuns e músicas na tela do carro
- [x] Otimização profunda: listas em etapas, linhas que só redesenham quando mudam, estado dos álbuns calculado uma vez, capas da nuvem em um pedido, músicas do aparelho lidas de uma vez, animação mais leve.
- [x] Pastas: uma só permissão para várias pastas dentro da pasta principal.
- [x] Capas dos links sincronizadas na conta; "Links externos" renomeado para "Links".
