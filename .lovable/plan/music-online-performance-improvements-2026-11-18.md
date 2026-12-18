# Music Online performance improvements

## Review results

The reported `src/main.tsx` and `applyAttachedRequirements` are absent from this project. The review found real performance issues elsewhere; no application code has been changed.

### Priorities and user impact

1. **Playback redraws unrelated screens.** Every audio progress update rerenders the workspace. Its merged library lists are recreated, defeating existing cached calculations. Large libraries do unnecessary work while listening.
2. **Independent cloud reads wait for each other.** A signed-in browser check started collections at 784 ms, tracks at 1,370 ms, and playlist entries at 1,873 ms after reload. These are request-start timings from one local check, not production speed benchmarks.
3. **Small edits reload the entire collection.** Renaming a link, changing playlist membership, and profile updates can refetch all music datasets. This adds traffic and visible waiting.
4. **Collection calculations repeatedly scan the library.** Album cards scan all tracks; playlist membership uses nested scans; each track row searches collections for its album name. Costs grow with collection size.
5. **Metadata parsing is eagerly imported.** The parser is only needed for MP3 imports but is in the browsing dependency chain. Production download savings must be measured, not assumed.
6. **Local resources lack unmount cleanup.** Remaining audio and cover object URLs are not released when leaving the workspace, potentially retaining memory.
7. **Repeated playback requests a new temporary file link.** Cloud track replay waits for another link request even when the previous link remains valid.

### Evidence and limits

- Existing tests: **14 passed**. Desktop and mobile public screens rendered without runtime errors or horizontal overflow.
- Real visitor measurements for `/` are insufficient to label the page slow: fewer than 30 readings per metric.

| Metric | Readings | p75 | Google good threshold |
|---|---:|---:|---:|
| LCP | 8 | 2.94 s | ≤ 2.5 s |
| FCP | 7 | 3.16 s | ≤ 1.8 s |
| INP | 5 | 120 ms | ≤ 200 ms |
| CLS | 8 | 0.699 | ≤ 0.1 |

- The cover image is 135,313 bytes at 1536 × 1024. Responsive compression is secondary to the confirmed rendering and request issues.
- Live tables already have owner and relationship indexes. Slow query execution or insufficient Cloud compute has not been established; no instance upgrade or speculative index changes are proposed.
- Existing security scan results report no findings but are outdated and do not include a recent deep scan. Run a scan from the Security tab for a current assessment; this is not a security certification.
- Production bundle sizes, Lighthouse scores, animation FPS, and causes of historical layout shifts remain unverified.

## Ordered implementation

### 1. Improve initial loading
- Load the MP3 parser only when importing files.
- Fetch collections, tracks, and playlist entries concurrently, preserving all pages, ordering, and error handling.
- Forward cancellation to reads and define deliberate cache freshness without removing cross-device refresh behavior.
- Verify cold signed-in loading, local/cloud imports, and request overlap.

### 2. Remove repeated playback work
- Stabilize library lists and cache derived album/playlist lookup indexes.
- Isolate elapsed-time updates in the progress controls rather than the whole workspace.
- Preserve seek precision, queue order, search, playlists, playback controls, and the close/reopen player behavior.
- Verify with render-count tests and desktop/mobile playback and search checks.

### 3. Reduce redundant requests safely
- Patch successful rename and playlist membership changes into the owner-scoped cache instead of reloading everything.
- Prevent profile-only updates from refetching music.
- Guard overlapping validated identity changes, retain private cache separation, and avoid obsolete-user requests.
- Reuse unexpired signed playback links in memory; renew on failure and clear on account transitions.
- Verify edits read back after reload, sign-out/account transitions, and repeated cloud playback.

### 4. Finish memory and asset improvements
- Release remaining hook-owned audio/cover URLs on unmount, without revoking files during ordinary rerenders or guest sign-out.
- Evaluate a smaller responsive cover while preserving its appearance and prioritizing the visible image; retain existing reduced-motion support.
- Measure large-library rendering before deciding whether additional list windowing or incremental cloud loading is warranted. Do not add those speculatively.
- Run all regression tests and real local/cloud flows; compare browser request and rendering evidence and document remaining measurement limits.

## Technical guardrails

- Keep the public workspace at `/`, native MP3 playback, official YouTube embeds, private owner-scoped access, and explicit guest uploads unchanged.
- Preserve the current four-file import concurrency limit and complete in-flight batches before reporting failure.
- Keep the existing design and features; no rewrite, account requirement for local listening, database migration, or package update without evidence.
- Record implementation decisions and completed work only after approval; execute and verify each step before the next.