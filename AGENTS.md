<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep manual cover review in a focused offline-ready dialog; confirmed replacements use existing device artwork storage and owner-scoped cloud uploads, overriding embedded/automatic images without changing music files.
- Keep automatic artwork matching in pure identity helpers, catalog lookups server-only, and image bytes in IndexedDB; preserve embedded art and owner-checked cloud covers. Network policy follows project memory.
- Search Deezer, Apple Music, MusicBrainz, Discogs, Last.fm (artist matching via MBID) and blocSonic independently; external "Baixar CD" resolves an artist-owned matching release through Sua Música's public metadata search, never guessed URLs or artist-search redirects; in-app downloads remain restricted to licensed blocSonic Archive releases with license revalidation and embedded attribution, so metadata discovery never grants audio rights.
- Normalize artist searches in pure catalog helpers and group results by artist before choosing latest releases, so partial names do not mix discographies.
- Keep browse filtering and sorting in pure helpers and selection scoped to visible track IDs; reuse existing owner-checked mutations for bulk actions so hidden songs and foreign owners are never included.
- Keep the public music workspace at `/`, with account actions inline, so local listening never requires sign-in.
- Keep one root MusicSession subscriber for validated identity transitions; owner-scoped browser queries use Cloud RLS for all private collections and files.
- Connected folders retired (refs dropped on load); device listening keeps opened songs in IndexedDB (never uploaded), so refresh keeps them.
- Persist device albums in IndexedDB via `src/lib/device-library.ts`, so they survive restarts offline; only explicit cloud imports or sync upload files.
- Parse MP3 metadata with music-metadata and use the native Audio engine; render YouTube with the official embedded player without extracting audio.
- Keep playlist membership separate from album ownership and enforce composite owner foreign keys to prevent cross-account references.
- Mark device-only tracks and collections with `local: true` and branch on that flag, since links have no file URL and cloud items can sit in device playlists.
- Keep music workspace orchestration in one hook and presentation in focused components with explicit workspace props, so screen changes stay localized without duplicating playback or session state.
- Reuse PasswordField for password visibility controls in account and recovery forms, so labels and accessible toggles stay consistent without changing authentication rules.
- Stage folders in a focused selection dialog with pure grouping helpers; keep relative paths and send only checked files to the existing importer, so mobile album selection remains explicit.
- Edit links by ID with pure URL validation; title edits preserve playback and URL changes stop stale audio, keeping references and paths intact.
- Resolve import albums first, read tags in a browser worker alongside bounded rolling uploads, and batch confirmed track writes; drain in-flight work and guard owner changes so navigation stays responsive without orphan uploads or cross-owner cache updates.
- Keep audio elapsed time in a player-owned external store subscribed only by progress controls, so playback ticks never redraw the library.
- Memoize merged music lists and shared collection indexes by actual source data, preserving library order and unique playlist membership.
- Read independent owner-scoped library datasets concurrently with cancellation and explicit freshness; patch confirmed small edits into that owner's cache to avoid full-library refetches.
- Validate identity changes with generation guards and clear private caches on owner changes; keep temporary playback URLs in player-scoped memory with early expiry and failure renewal.
- Track local object URL ownership and release remaining URLs on workspace unmount, so leaving the page does not retain imported file resources.
- Persist continue-listening and recently played IDs in device storage via pure music-resume helpers; cloud, link and stored device tracks resume by ID.
- Keep cloud reads, storage paths and file transfers in `src/lib/music-cloud.ts`, so hooks hold state and flow logic only and the bucket/path convention lives in one place.
- Keep back-button history handling in `use-music-history`, so screens and open dialogs map to history entries without spreading popstate logic through the workspace hook.
- Android app: Capacitor shell loading the published site (keep `server.url` on this project's published URL); native media via `src/lib/native-media.ts`, Android Auto via local `capacitor-android-auto` plugin + `src/lib/android-auto.ts` (no-ops in browsers), so web code is never forked.
- Keep external store links on Android opening through `src/lib/native-links.ts` (in-app browser tab), so installed apps like Sua Música cannot hijack paths they don't support; browsers keep normal links.
- Show skeletons until sign-in and library reads finish; lazy-load rare screens, so first load stays light and stable.
- User playlists are removed from the UI (only the playback queue, "Fila", remains); stored playlist data is left untouched.
- Transfers use rolling queues; offline progress counts atomic device saves, not received bytes.
- Keep album/link highlights separate from collections and playback; AlbumCard and TrackRows gate activation and menus on highlight to prevent accidental actions without changing bulk selection.
- Gate album transfers with normalized-name helpers and fresh owner-scoped cloud reads; independent albums block copies, linked partial ones resume.
- Long lists: `use-progressive-list`, memoized rows with ref-backed handlers, `albumStatusIndex`; taps never rescan the library.
- Cloud imports retry idempotent writes with cancellable backoff and owner guards, so lost responses do not duplicate songs.
- Queue additions use pure `queueNext`/`queueLast`; balanced volume is an opt-in compressor built on first enable (audio routes once).
- Native Android updates ship as direct APKs: `public/android-update.json` (versionCode, url, sha256) drives the in-app offer via `src/lib/native-update.ts`; build with `scripts/build-android.sh` using the one stable signing key and a higher versionCode, so installs update in place without wiping device music.
