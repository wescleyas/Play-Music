# Music Online performance verification

## November 29, 2026: approved performance pass

- Baseline published `/` p75: FCP 2806 ms (47), LCP 6362 ms (47), INP 188 ms (43), CLS 0.3464 (50), last seven days. No post-publication improvement claimed.
- Baseline initial HTML-referenced JS: 952000 decoded bytes, estimated gzip 292666 bytes, including telemetry; CSS 125400 decoded bytes. New production bundle totals are not measured before publication.
- Removed unused FolderSources and retired connection/rescan orchestration (library hook 1876 → 1310 lines); kept pure helper tests and legacy-reference cleanup. Playlist rows remain preserved and queried when a saved playlist exists; album-only accounts skip that request.
- Device startup reads metadata and file keys, not audio. Browser with 300 real MP3 copies: zero file-byte reads before playback, exactly one after the first play. Offline playback passed. Original startup opened every stored audio file.
- Device v4 migrates old v3 metadata/order/artwork, preserving custom covers; downloads atomically append per-track metadata and files without rewriting the growing track snapshot. General edits still save the full metadata state.
- Transfer backlog bounded to two batches plus concurrency; playback cache owns at most three audio URLs, closes on stop/unmount, and rejects late completion. Balanced AudioContext closes; preload completion has generation guards. Position saves do not serialize queue IDs every tick.
- Confirmed cloud deletion performed zero full-library GETs, and deletion read back after reload. 30 valid MP3s imported with an unsaved typed album name, read back after reload, downloaded off-line and played after reopening. Temporary cloud album was deleted.
- 120 transient MP3s opened in 425–449 ms in local checks, versus 430 ms baseline: no meaningful speed percentage established. Playback/pause passed; transient songs disappeared on reload, with no cloud upload.
- Artwork replacement releases superseded URLs; unchanged effective covers retain track identity. Session enrichment publishes batches with one serialized worker pool; staging name grouping is linear and totals memoized.
- Optional queue/folder/About/device/cover screens load separately. Offline service worker already precaches catalog among 69 asset references; full offline coverage retained and installation moved after load/idle rather than dropping chunks.
- Real Captive Portal search returned artists and albums from available sources, exposing Discogs/Last.fm unavailability. Sources return independently; metadata cache bounded to 64 keys/5 minutes. Deezer/MusicBrainz have bounded pagination, explicit truncation; fresh licensed album validation stays uncached.
- Browser/cloud ZIPs use shared incremental pass-through construction; no album-wide Uint8Array map or synchronous zipSync. Final ZIP Blob remains in memory because the browser download API needs it. Catalog-to-cloud handoff still retains the selected album's File objects before the existing uploader; this is not advertised as a streaming cloud import.
- Desktop/mobile 320/390/1280px: no overflow or page errors in populated playback, library and About flows. Initial account/sidebar and recommendation placeholders reserve space without changing final appearance.
- Tests cover bounded backlog, on-demand/late URL resolution, atomic append/rollback, legacy migration/custom artwork, cache TTL/eviction/failure, incremental ZIP attribution, queue-position writes, AudioContext cleanup, deletion reads, saved-playlist compatibility, byte accounting and paginated providers.
- Final regression suite: 207 tests passed in 42 files. Three tests for the removed folder-connection functionality were retired; the pure folder helpers remain covered. Optional mobile folder/cover dialogs opened and closed without errors, and the recovery route retained its correct title.
- No compute/index/schema tuning: measured track SELECT mean 3.62 ms and collection SELECT mean 0.97 ms. No dependency updates, FPS/RAM claims, Lighthouse score, or security certification.


## Implemented
- Lazy metadata parser import; concurrent paginated owner-scoped reads with cancellation and a 30-second freshness window. Focus/reconnect and explicit mutation refresh remain available.
- Stable merged lists and shared collection/membership indexes preserving library order.
- Player-owned progress store: audio ticks update only the progress subscriber.
- Confirmed rename and membership edits patch their owner's cache; profile changes no longer invalidate all music.
- Generation-guarded identity resolution, private-cache cleanup on owner transitions, and cancellation of superseded reads.
- Player-scoped temporary URL cache with early expiry and failure renewal; cleared on identity changes.
- Hook-owned audio/cover object URL cleanup on unmount.
- Responsive WebP cover versions and font preconnections, with unchanged design.

## Observed checks
- Independent table request starts changed from 784 / 1370 / 1873 ms in the baseline check to 943 / 944 / 945 ms in the later check. The reliable outcome is concurrency; these single local runs do not establish a production speed percentage.
- Guest eight-file import and signed-in folder import read back through the UI after reload. Temporary verification albums were removed.
- Local playback, progress movement, seek, pause, close/reopen, and 390-pixel mobile layout verified.
- Cloud folder rename and playlist membership persisted after reload. Rename and membership operations produced zero full-library GETs; repeated cloud playback produced zero additional signing POSTs.
- Profile save produced zero music dataset reloads. External-link rename persisted and the official YouTube iframe rendered; playback availability remains YouTube-controlled.
- Sign-out returned to the guest screen. No runtime errors were observed in these flows.
- Cover source decreased from 135,313 bytes to 84,568 desktop / 32,038 small-screen bytes, approximately 37% / 76% smaller before transport compression. Browser confirmed image decoding.
- Synthetic 300-track fixture: initial render approximately 2092 ms including navigation/account loading; search settled in 47 ms. This is a local fixture, not real visitor performance. No list windowing or query pagination redesign was justified by this check.
- 22 regression tests passed, covering parallel batching, library stability, cache patching, playlist order, progress render isolation, object URL cleanup, identity races, link expiry, playback and routing.

## Remaining measurement limits
- No claimed Lighthouse score, production bundle reduction, animation FPS, or improved real-visitor percentile: insufficient traffic and no production benchmark were available.
- Existing owner/relationship indexes were retained; no Cloud compute upgrade, database migration, or speculative tuning was performed.
- Historical visitor layout shifts were not reproduced as a specific cause; mobile/public screens had no horizontal overflow.
- Security findings were only read from existing outdated scans; no security certification or new deep review was performed.