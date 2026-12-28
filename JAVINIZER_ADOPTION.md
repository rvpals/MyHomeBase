# Javinizer adoption: what was ported, how it works, how to move it

**What this is:** the complete record of how parts of
[Javinizer-Go](https://github.com/javinizer/javinizer-go) (MIT) were adopted into
MyHomeBase. It covers the video-metadata lookup, the `.nfo` writer, the pictures, and the
**Tools → Video Library Preparation** tool that uses them. It has enough detail to lift
the code into another TypeScript/Node project, or to rebuild it from scratch.

**Written:** 2026-12-28. **Status:** built, unit-tested (about 400 tests across the
pieces below), released for the core and the first fallback sources. Live use on the NAS
showed r18.dev timing out, which is why the fallback sources and the Code Tester check
exist.

**Read with:** [JAVINIZER_PORTING_PLAN.md](JAVINIZER_PORTING_PLAN.md), the original
evaluation of the Go code: its pipeline, what was worth porting, and what wasn't.

---

## 1. Summary

| Piece | Where | What it does |
|---|---|---|
| **video-metadata** | `src/lib/video-metadata/` | Looks a video up by its ID on 4 sources (r18.dev, libredmm, JavBus, Jav321), as a fallback chain with a circuit breaker per source. Downloads the cover and screenshots. Writes a Kodi `.nfo`. No UI, no tables. |
| **video-prep** | `src/lib/video-prep/` | The run: an input folder of videos in, one ready-to-file folder per video out (`<ID>/<ID>.mp4`, `<ID>.nfo`, `fanart.jpg`, `<ID>_SS_01.jpg`, `<ID>_SS_02.jpg`). |
| **Screen** | `src/app/(protected)/modules/[slug]/tools-video-prep-*.tsx` | Tools → Video Library Preparation: folder pickers, 3 switches, Start/Stop, a progress bar and a Log. |
| **CLI** | `src/cli/video-prep.ts`, `src/cli/check-r18.ts` | The same use-cases from a terminal. |
| **Code Tester check** | `src/lib/code-test/r18-*.ts` | Admin → Code Tester → **Video source check**: walks DNS → TCP (IPv4/IPv6) → TLS → page → lookup → cover for any source, with a one-line diagnosis. |
| **Intake changes** | `src/lib/video-library/` | The Video Library's folder intake reads `<personal_note>` and `<ID>_SS_##.jpg`, and allows 400-character titles. |

**Ported from Javinizer:**
- the r18.dev / libredmm / JavBus / Jav321 lookup logic;
- the DMM content-ID rules and the 24,271-row prefix table;
- the video-ID matcher used as a same-video guard (`MatchMovieID` / `MovieIDPicker`);
- Cloudflare challenge detection;
- the DMM cover and screenshot URL rules and the NOW PRINTING placeholder hash;
- the `.nfo` element set;
- the per-source minimum-gap rate limiter and the circuit-breaker idea.

**Not ported (deliberately):**
- Javinizer's 670-line filename matcher, since the simple ID guess is enough for clean names;
- DMM direct (geo-blocked outside Japan, needs headless Chrome);
- JavLibrary and JavDB (Cloudflare, needs FlareSolverr);
- the per-field merge across sources;
- the organizer, template engine, undo/history, API server, TUI, desktop app, translation and actress database.

**Licence:** keep `Copyright (c) 2026 Javinizer contributors. MIT License` in the header
of every ported file. Every file listed in §4 already carries it.

---

## 2. The end-to-end flow

```
Input folder                                Output folder
  NSIS-0449 (beach).mp4        ──►            NSIS-0449/
                                                NSIS-0449.mp4        (moved or copied)
  [VR mode] DEVR-066 (note)/                    NSIS-0449.nfo        (Kodi XML + <personal_note>)
    part1.mp4, part2.mp4 …     ──►              fanart.jpg           (the cover)
                                                NSIS-0449_SS_01.jpg  (screenshots)
                                                NSIS-0449_SS_02.jpg
                                                       │
                                                       ▼
                         Video Library → Intake from a folder that contains meta data
                         (title, description, tags, actors, Personal note, thumbnail,
                          screenshots — then filed into the library)
```

For each video, A to Z:

1. **Parse the name.** ID plus a note from the name's first `( … )`.
   - No ID: skipped.
   - An ID an earlier file already had: skipped. It is never treated as a part.
2. **`<output>/<ID>` already exists:** skipped. A run never writes into a folder it didn't create.
3. **Look up** through the fallback chain r18.dev → libredmm → JavBus → Jav321. The first source that finds it wins. None does: skipped, input left alone.
4. **Cover:** from the finding source. If that fails, ask the other sources for theirs. None usable: the folder is still built, without `fanart.jpg`.
5. **Screenshots** (switch, on by default): the first 2 usable ones from the source's list, trying up to 6 URLs.
6. **Create the folder and place the video:**
   - **Clean-up on: move it.** A `rename` on the same volume is instant. Across volumes it is copy, size check, then delete.
   - **Clean-up off: copy it**, asking for a copy-on-write clone first (`COPYFILE_FICLONE`).
   - Then check the size, and write `fanart.jpg`, the `_SS_` files and the `.nfo`.
7. **Any failure in step 6:** moved files go back to the input, the half-built folder is removed, and the input is left as it was. **All or nothing per video.**
8. **VR mode with clean-up:** the emptied input sub-folder is removed with `rmdir`, so a folder still holding other files is kept.

**Stop** is honoured between videos, so a video is never half-moved. The run gives up only
when **every** source has tripped its breaker.

---

## 3. Design decisions (and why)

| Decision | Why |
|---|---|
| **A fallback chain, not Javinizer's merge.** First source that finds the video wins. | One site per video normally, which is gentler on every site and simpler. Trade-off: a video found only on Jav321 gets fewer fields. |
| **r18.dev first.** | Free JSON API, English titles, Javinizer's default. libredmm and Jav321 give Japanese titles; JavBus is read at `/en/`, but its titles are probably still Japanese (unverified). |
| **A circuit breaker per source.** 3 failures *in a row* that mean the source itself is in trouble (timeout, 401/403/451, 429, 5xx) leave it out for the rest of the run. "Not found" never counts. | One dead site no longer ends the run, which is what happened live ("r18.dev refused 3 lookups in a row"). The chain moves on. |
| **One HTTP client per source**, each with a 1 request/second gap, plus one client for pictures. | One site's backoff never slows another. |
| **An honest User-Agent** (`MyHomeBase/0.1.0 (self-hosted personal video library)`), never a browser's. | Courtesy. Javinizer's r18dev scraper does the same. It does not defeat bot walls, and isn't meant to. |
| **Detect walls, never bypass them.** A Cloudflare challenge, JavBus's age/driver page or a proxy block page counts as "blocked". | Bypassing needs FlareSolverr or a headless browser; not worth it. |
| **A move, not copy-then-delete, when clean-up is on.** | The first version copied every byte (1–3 min per video on NAS disks). A rename is instant on one volume. |
| **The prefix table is generated into a `.ts` module.** | Next.js standalone builds only ship files the bundler traces. A `.gz` read with `fs` at runtime would be missing on the NAS. |
| **A hand-written `.nfo` writer, not `xmlbuilder2`.** | One fixed, write-only shape with three attributes; about 80 lines. |
| **`cheerio` only for the two HTML sources.** | r18.dev and libredmm are JSON. Jav321 is mostly regex over HTML, as in Javinizer. |
| **VR parts keep their original file names.** | Min, 2026-12-27: the Video Library's intake renames parts when it files them. |
| **Screenshots named `<ID>_SS_##.jpg`.** | Min's naming, so the intake can find them by ID. |

---

## 4. Files (MyHomeBase paths)

### 4.1 `src/lib/video-metadata/` (portable, no UI, no database)

| File | Role | Ported from (Go) |
|---|---|---|
| `types.ts` | `ScrapedMovie`, `ScrapedActress`, `ScrapeError` (kinds below), `isSourceTrouble` | `models.ScraperResult`, `models/scraper_error.go` |
| `ports.ts` | `MetadataHttp` (`getText`, `getBytes`, `postForm`), `HttpReply` (`finalUrl`, `retryAfter`), `MovieMetadataSource` | — |
| `http.ts` | `FetchMetadataHttp`: Node `fetch`, User-Agent, 30 s timeout, rate gap, 429/503 retry with `Retry-After` | `scraper/r18dev` retry rule |
| `rate-limiter.ts` | `createMinimumGapLimiter(gapMs)`: fixed gap with `cooldown()`; no bursts | `internal/ratelimit` |
| `content-id.ts` | Video ID ↔ DMM content ID, candidates, core match | `r18devdump/content_id_candidates.go`, `scraper/r18dev/r18dev.go` |
| `content-id-prefixes.ts` + `.data.ts` | The 24,271-row series → prefix table, parsed once | `r18devdump/content_id_prefixes.tsv.gz` |
| `movie-id.ts` | `matchMovieId`, `movieIdsConflict`, `sameMovieId`, `MovieIdPicker` | `scraperutil/movie_id.go` (line for line) |
| `challenge.ts` | `isCloudflareChallengePage`, `isJavbusDriverVerifyPage`, `isProxyBlockPage` | `internal/challengedetect` |
| `dmm-urls.ts` | `ps→pl` cover upgrade, the awsimgsrc CDN rewrite, `jp-` screenshot fix, Referer per host | `imageutil` |
| `cover-image.ts` | `downloadCover`, `downloadScreenshot`, `imageFormatOf` (JPEG/PNG/WebP), placeholder hash | `scraper/image/placeholder` |
| `nfo-writer.ts` | `writeMovieNfo(movie, { personalNote })` | `internal/nfo` |
| `text.ts` | `cleanText`, `parseFlexibleDate`, `actressFromName`, `resolveUrl`, `decodeEntities`, `byteLength`… | `scraperutil` helpers |
| `fallback-source.ts` | `FallbackMovieSource`: chain, breakers, `lookupDetailed`, `alternatives` | the breaker idea from `scrape/circuit_breaker.go` |
| `sources/r18dev(-parse).ts` | r18.dev JSON | `scraper/r18dev` |
| `sources/libredmm(-parse).ts` | libredmm JSON, 202 polling, `works[]` disambiguation | `scraper/libredmm` |
| `sources/javbus(-parse).ts` | JavBus HTML (cheerio), `.com` then `.org`, age cookies | `scraper/javbus` |
| `sources/jav321(-parse).ts` | Jav321 HTML, POST search, label regexes | `scraper/jav321` |
| `fake-http.ts` | Scripted `MetadataHttp` for tests | — |
| `fixtures/*.json` | Javinizer's recorded r18dev replies and its libredmm reply | Go `testdata/` and inline test JSON |
| `index.ts` | The front door; import from here | — |

**Dependency on the host app:** `video-metadata` imports nothing from MyHomeBase except `zod`.

### 4.2 `src/lib/video-prep/` (the run)

| File | Role |
|---|---|
| `types.ts`, `schema.ts` | Run input (`inputPath`, `outputPath`, `cleanUpInput`, `vrMode`, `downloadScreenshots`), items, summary, snapshots, log lines |
| `file-name.ts` | `parsePrepFileName`, `parsePrepFolderName`, `planPrepItems`, `planVrItems`, `naturalCompare` |
| `prepare.ts` | `checkVideoPrepRun`, `prepareVideos`, the cover fallback, screenshots, move/copy/rollback |
| `images.ts` | `createImageFetcher` (downloads, converts PNG/WebP to JPEG), `screenshotFileName` |
| `ports.ts`, `file-store.ts` | `VideoPrepFileStore` (exclusive copy and write, `moveFile` with EXDEV fallback, `removeFolderIfEmpty`) and its Node implementation |
| `run.ts`, `run-registry.ts` | Background run, in-memory registry pinned on `globalThis`, one run at a time, Stop flag |
| `browse.ts`, `settings.ts`, `root.ts` | Folder browsing confined to an admin root (`tools_video_prep_root`) |
| `fakes.ts` | In-memory file store, fake sources and image fetcher |

**Dependencies on the host app:**
- `@/lib/video-library`: `guessVideoCodeFromFileName`, `guessDescriptionFromFileName`, `VIDEO_MAX_PARTS` (20), `VIDEO_PERSONAL_NOTE_MAX` (2000);
- `@/lib/shared/file-root`: `resolveInsideRoot`, `listChildFolders`, `errorCode`;
- `@/lib/module-settings`, `@/lib/modules`: the root setting;
- the Video Library's `SharpVideoImageProcessor`, for JPEG conversion.

§8 says how to replace each in another project.

### 4.3 Elsewhere
- `src/lib/wiring.ts`: builds the 5 HTTP clients, the chain, the image fetcher and `codeTestR18`.
- `src/lib/code-test/r18-check.ts`, `r18-diagnosis.ts`, `r18-network.ts`: the source check.
- `scripts/gen-content-id-prefixes.mjs`: regenerates the prefix module from Javinizer's `.tsv.gz`.
- Screens: `tools-video-prep-view.tsx`, `tools-video-prep-actions.ts`, `tools-instructions.tsx`, `admin/configuration/application/video-prep-root-control.tsx`, `admin/code-tester/view.tsx`.

---

## 5. The rules, in enough detail to rebuild

### 5.1 Video ID from a file or folder name (host app's guess, not Javinizer's)
```ts
// guessVideoCodeFromFileName (video-library/library-layout.ts)
const stem = fileName.replace(/\.[^.]+$/, "");
const m = /(?:^|[^A-Za-z0-9])([0-9]?[A-Za-z]{2,8})[-_ ]?(\d{2,6})(?![0-9])/.exec(stem);
// rejected "letters": /^(?:\d?k|fps|hd|uhd|vr|x|img|vid|mvi|dsc|dscn|pxl|gopr|gh|gx|mov|clip)$/i
// result: `${letters.toUpperCase()}-${digits}`   e.g. "NSIS-0449", "SIVR-00123"
// note = text of the first ( … ) in the stem, trimmed, cut to 2000 chars
```
- A **folder name** is parsed as `<name>.folder`, so a dot inside it (`(v1.5)`) is never read as an extension.
- **Not recognised:** FC2 (7+ digits), uncensored date IDs (`carib 050317-423`) and `T28-…`. Javinizer's full matcher (see the porting plan §1.1) handles those, if needed.

### 5.2 Same-video guard (`movie-id.ts`, exact port)
- Parse each ID:
  - an optional DMM channel prefix `^[hn]_\d+`;
  - then `^(\d*)([a-z]+\d*)[-_ ]+(\d+)[-_ ]?([a-z]{0,3})$`;
  - else the compact form `^(\d*)([a-z]+)(\d+)([a-z]{0,3})$`, where digits beyond 5 in the number move into the series.
- Numbers are zero-trimmed, and a suffix `hd` becomes `h`.
- **Grades, worst to best:** `Conflict`, `SuffixDiffers`, `Unknown`, `PrefixMissing` (`LUXU-1500` vs `259LUXU-1500`), `Exact`.
- **`movieIdsConflict`** = grade is `Conflict`. Every source refuses a page whose ID conflicts with the one asked for (`BF-342` landing on `ABF-342` becomes "not found").
- **`MovieIdPicker`:** among search results, the highest grade ≥ `PrefixMissing` wins. Two different titles tied at the top means no pick.
- **Tests:** Javinizer's full table, 47 cases plus 9 picker cases (`movie-id.test.ts`).

### 5.3 DMM content IDs (`content-id.ts`)
- **`compactVideoId`:** lower-case, no `-`, no spaces (`IPX-535` → `ipx535`).
- **`dvdIdVariations`:** `[compact(id), compact(stripDmmPrefix(id))]`, de-duplicated. `stripDmmPrefix` removes a leading number: `118abp00420` → `abp00420`.
- **`contentIdCandidates(id, table)`:**
  - for each prefix the table lists for the series (`["", "1"]` when the series isn't listed), emit `prefix+series+%05d`, then `prefix+series+%03d`;
  - a raw content ID given as input goes first;
  - otherwise the direct compact form goes last.
  - Example: `NSIS-0449` → `nsis00449, nsis449, 1nsis00449, 1nsis449, nsis0449`.
- **Prefix table:** `series<TAB>p1,p2,…`, where an empty prefix is a real one (`abp → 118`, `ipx → "",4,5,6,7,9,77,88`). Regenerate with `node scripts/gen-content-id-prefixes.mjs <content_id_prefixes.tsv.gz>`.

### 5.4 Sources

**r18.dev** (`https://r18.dev`, JSON, no key):
1. Request `GET /videos/vod/movies/detail/-/dvd_id=<variation>/json` for each variation.
   - A reply whose own `dvd_id`, compacted, equals the variation gives its `content_id`.
   - A reply with no `dvd_id` whose `content_id` core-matches is kept as a fallback.
2. Otherwise request `GET …/combined=<candidate>/json` for each candidate, until the reply matches. It matches when the reply's dvd_id equals the ID, or its content_id equals it, or the content_id core-matches.
3. Otherwise use the fallback from step 1, else **not_found**.
- **Stops at once** on 401/403/451 (blocked), 429 (rate_limited) or 5xx (unavailable). An HTML page served with 200 counts as a miss.
- **Headers:** `Accept: application/json, text/html, */*`, `Accept-Language: en-US,en;q=0.9,ja;q=0.8`, `Referer: https://r18.dev/`.
- **Mapping:**

  | Field | Taken from |
  |---|---|
  | title | `title_en`, else `title_ja` |
  | originalTitle | `title_ja` |
  | description | `description_en`, else `description` |
  | director | `directors[0]` romaji/kanji, else `director_en`/`director` |
  | maker / label | `maker_name_en`, `maker_name_ja`, `maker.name` (label the same way) |
  | series | `series_name_en`, `series_name_ja`, `series.name`, `series_name` |
  | genres | `categories[].name_en`, else `name_ja`/`name`, de-duplicated ignoring case |
  | actresses | `name_romaji` or `name_kanji`; photo is `image_url`, prefixed with `https://pics.dmm.co.jp/mono/actjpgs/` when relative |
  | cover | `jacket_full_url`, `images.jacket_image.large2`, `.large`; then `//` → `https:` and `ps.jpg` → `pl.jpg` |
  | screenshots | `gallery[].image_full`, else `images.sample_images` |
  | trailer | `sample_url`, else `sample.high`/`.low` |
  | release date | only if `YYYY-MM-DD` |
  | runtime | `runtime_mins` > 0 |

**libredmm** (`https://www.libredmm.com`, JSON, no key; Japanese titles):
- **Request:** `GET /api/v1/movies/<id>`, with `Accept: application/json, text/plain, */*` and `Accept-Language: ja,en-US;q=0.8,en;q=0.6`. The server resolves `IPX-535` or `ipx00535` itself.
- **How replies are handled:**
  - **200 + `movie`:** the result.
  - **200 + `works[]` only** (an ambiguous ID): ask **once** more for the first work's `code`. That re-ask doesn't count as a poll.
  - **200 + `err`/`detail`/`title`:** error "unknown". **200 + nothing:** not_found.
  - **202 (still fetching):** wait `Retry-After` clamped to 1–10 s (else 1.5 s), then ask again; **4 tries**, then "unavailable".
  - **404:** not_found. 401/403/451: blocked. 429: rate_limited. 5xx: unavailable.
  - **HTML with 200:** error "unknown".
- The body is stripped of ANSI escapes and control characters, then read from its first `{`.
- **Mapping:**

  | Field | Taken from |
  |---|---|
  | id | `base_code`, `code`, else the asked ID |
  | content id | the product marked `preferred`, else the first product's `content_id`, else the ID |
  | title | `title` (Japanese) |
  | director, maker, label, series | the first `.name` of each list |
  | genres | `genres[].name` |
  | actresses | `name` (and `image_url`, `http` → `https`) |
  | cover | `cover.url`, else `cover.thumb_url`, then `ps` → `pl` |
  | screenshots | `sample_images`, else `sample_images_small` with `-N.jpg` → `jp-N.jpg` |

- **Same-video guard:** added in this port; Javinizer's libredmm has none.

**JavBus** (HTML, `cheerio`):
- **Headers:** `Accept: text/html…`, `Accept-Language: ja,en-US;q=0.8,en;q=0.6,zh;q=0.5`, **`Cookie: age=verified; dv=1; existmag=mag`**, `Upgrade-Insecure-Requests: 1`.
- **Search order:**
  1. `https://www.javbus.com/search/<id>&type=0&parent=uc`
  2. `/uncensored/search/<id>&type=0&parent=uc`
  3. the same two on `https://www.javbus.org`
- **Picking a result:** `MovieIdPicker` over each `a.movie-box[href]`, offered by its first `<date>` text and by the last segment of its link path.
- **Detail page:** read in **English** (`/en/<ID>`; any `en|ja|zh|cn|tw` segment is swapped).
- **Stops at once** on an age wall (final URL or body containing `/doc/driver-verify`, `age verification javbus`, `driver verification`, `driver-verify?referer=`), a Cloudflare page or 401/403/451 (blocked), or 429. Other failures go on to the next search.
- **Not found vs failed:** if any search answered with a result list and none named the ID, it's not found; if nothing answered at all, the last error is reported.
- **Parse:**
  - **ID and title:** `<title>` lower-cased against `^([a-z0-9_-]+)\s+(.*?)\s*-\s*javbus`; the title is the original text after the ID, minus `" - JavBus"`. Fallbacks: the ID from the info row `品番|識別碼|识别码|id`, the title from `h3`, then `a.bigImage img[title]`.
  - **Info rows** (`#info p, .info p`): a row matches when its `span.header`, lower-cased with trailing `:` removed, *contains* a label. Link-valued fields take the first `<a>` text, else the row text after the label.
    - date: `発売日|發行日期|发行日期|date`
    - runtime: `収録時間|長度|长度|runtime|length` (first number)
    - director: `監督|導演|导演|director`
    - maker: `メーカー|製作商|制作商|maker|studio`
    - label: `レーベル|發行商|发行商|label`
    - series: `シリーズ|系列|series`
  - **Description:** `meta[name=description]`, else `og:description`.
  - **Actresses:**
    - first pass: `#star-div, #avatar-waterfall, .star-show, .star-name a[href*='/star/']`, named by `img@title`, `a@title`, then the text, with the photo from `img@src`;
    - second pass: `#info a[href*='/star/']`;
    - invalid names dropped (`出演者`, `演員`, `演员`, anything containing `<`, `>`, "click to enlarge", `画像を拡大`, `点击放大`, `點擊放大`).
  - **Genres:** `#genre-toggle a` plus `#info a[href*='/genre/']`.
  - **Cover:** the first attribute that resolves to an image URL, in order: `a.bigImage@href`, `a.bigImage img` (`src`, `data-src`, `data-original`), then `#cover img` (the same three).
  - **Screenshots:** `a.sample-box@href` / `#sample-waterfall a@href`, else the `img` inside them (and `.photo-frame img`).
  - **Trailer:** `video source@src`.

**Jav321** (HTML; mostly regex, as in Javinizer):
- **Search:** `POST https://jp.jav321.com/search` with the form field `sn=<id>`.
  - If the reply ended on a `/video/` URL, that's the answer, unless its path ID conflicts with the asked ID (not_found).
  - Otherwise each `a[href*='/video/']` in the result list is offered to `MovieIdPicker`, named by the ID found in its parent's text, else its own text, and by its path ID.
- **Labelled values:** regex `<b>\s*LABEL\s*</b>\s*:\s*([\s\S]*?)<br` (case-insensitive) over the serialised HTML (`$.html()`), with tags stripped and entities decoded. Link-valued fields end at `<br|</div>|</p>|$` and take the first `<a>` text.
  - ID: `品番|識別碼|识别码|ID`
  - date: `発売日|配信開始日|日期|date`
  - runtime: `収録時間|長度|长度|length|runtime`
  - maker: `メーカー|片商|maker|studio`
  - series: `シリーズ|系列|series`
  - description: `説明|介紹|介绍|内容|description`, after `meta[name=description]` and `og:description`, keeping the first that's at least 20 **bytes** and free of ad-script markers (`adsbyjuicy`, `adzone`, `juicyads`, `jads.js`, `adxadserv`, `window.ads`, `videojs(`, `$(document`, `function(`, `push({'adzone'`)
  - actresses: `出演者|女優|女优|演員|演员|actress|actor`, from link texts, else the plain text split on `, 、 / | ・ &` and whitespace; at most 80 bytes each; `（）` → `()`
- **ID:** taken from the labelled row, else the ID in `.panel-heading h3`. A numeric label prefix in the URL path wins (`/video/261ara-193` → `261ARA-193`).
- **Title:** the heading with the ID removed, else `og:title`/`<title>` minus `" - JAV321"`.
- **Pictures:** cover from `a[href*='/snapshot/'] img@src`, else `og:image`. Screenshots from the snapshot `img`s, else the snapshot links.
- **No** director, label, trailer, rating or actress photos.

### 5.5 Fallback chain and breakers (`fallback-source.ts`)
- **`lookupDetailed(id)`** asks each source in order and returns `{ movie?, attempts[], error? }`.
  - Each attempt's outcome is `found`, `not_found`, `trouble` or `tripped`.
  - **Trouble:** `ScrapeError` of kind blocked, rate_limited or unavailable. It adds 1 to that source's count.
  - **An answer** (found, or not_found including a different-video page) resets the count to 0.
  - **Tripped:** count ≥ 3 (`SOURCE_TRIP_AFTER`); the source is skipped for the rest of the run.
- **`exhausted()`:** every source has tripped; the run gives up. **`startRun()`** clears all counts.
- **When nothing found it:** the error is `not_found` if any source answered; otherwise it's the trouble kind.
- **`alternatives(id, exceptSource)`:** an async generator over the other untripped sources, in order. Each is asked only when the caller pulls it, and breakers count. Used for the cover fallback.

### 5.6 HTTP (`http.ts`)
- **Node's built-in `fetch`** with `redirect: "follow"` and `AbortSignal.timeout(30 s)`. Headers: `User-Agent: MyHomeBase/0.1.0 (self-hosted personal video library)`, `Accept-Encoding: gzip`.
- **Retries:** 429 and 503 are retried up to 3 times. The wait is the larger of `2^attempt` s and `Retry-After` (seconds or an HTTP date), capped at 60 s, applied as a limiter cooldown.
- **Non-2xx statuses are returned, not thrown.** Only "no reply at all" (timeout, refused) throws `ScrapeError("unavailable")`.
- **`postForm`** sends `application/x-www-form-urlencoded`.
- **Replies carry** `finalUrl` (after redirects) and `retryAfter`.
- **Node's `fetch` ignores `HTTPS_PROXY`.** To use a proxy you'd need `undici`'s `ProxyAgent`; that isn't built.

### 5.7 Pictures (`dmm-urls.ts`, `cover-image.ts`, `video-prep/images.ts`)
- **Cover URLs to try:** for `pics.dmm.co.jp/…/<cid>/<cid>pl.jpg`, first `https://awsimgsrc.dmm.com/dig/{digital/video|digital/amateur|mono/movie}/<cid>/<cid>pl.jpg` (higher resolution), then the original. Any other host is tried as given.
- **Referer:** `https://www.dmm.co.jp/` for `*.dmm.co.jp`/`*.dmm.com`; otherwise the image's own origin.
- **Accepted when:** HTTP 200; JPEG (`FF D8 FF`), PNG (`89 50 4E 47`) or WebP (`RIFF…WEBP`); between 10 KB and 25 MB; and not the DMM NOW PRINTING SHA-256 `efea457c7fc0fae1eb0ec93f4f719189e38b0679cac47c11b829740d9b5675d8`.
- **PNG/WebP** are converted to JPEG with sharp, the host app's lazy-loaded adapter, max edge 8192. A JPEG is written exactly as downloaded.
- **Screenshot URL fix** (DMM hosts only): drop the query; `abc00001-1.jpg` → `abc00001jp-1.jpg`, unless the name already contains `jp-` or ends in `pl.jpg`/`ps.jpg`.
- **Screenshots:** `PREP_SCREENSHOT_COUNT = 2`, `PREP_SCREENSHOT_TRIES = 6`. The file name is `` `${ID}_SS_${n.padStart(2,"0")}.jpg` ``.

### 5.8 The `.nfo` (`nfo-writer.ts`)
- Starts with `<?xml version="1.0" encoding="UTF-8"?>`, then `<movie>`, two-space indent.
- **Element order:**
  1. `title`, `originaltitle`, `sorttitle` (the ID), `id`
  2. `uniqueid type="contentid" default="true"`
  3. `plot`, then **`personal_note`** (this app's own element)
  4. `runtime`, `year`, `releasedate`, `premiered`, `director`
  5. `actor*`, each with `name`, `altname` (the Japanese name when it differs), `role` (Actress) and `order`, then `thumb`
  6. `studio`, `maker`, `label`, `set/name`
  7. `genre*`
  8. `thumb aspect="poster"` (the cover URL)
  9. `fanart/thumb*` (screenshot URLs), `trailer`
- **Empty values are left out.** Text is XML-escaped, and characters XML 1.0 forbids are dropped.
- Kodi and Jellyfin ignore elements they don't know, `<personal_note>` included.

### 5.9 Files on disk (`video-prep/file-store.ts`)
- **Never overwrites:**
  - copy: `copyFile(…, COPYFILE_EXCL | COPYFILE_FICLONE)`;
  - write: `writeFile(…, { flag: "wx" })`;
  - output folder: a plain `mkdir`, which fails if anything is there.
- **`moveFile`:** check the target doesn't exist, because Linux `rename` silently replaces, then `rename`. On `EXDEV`: copy, compare sizes, delete the original.
- **`removeFolderIfEmpty`:** `rmdir`; `ENOTEMPTY`/`EEXIST` returns `false`.
- **Every path is confined** to an admin-set root (`resolveInsideRoot`), so a client can't reach outside it. Blank root means the tool is off.

### 5.10 VR mode (`planVrItems`)
- Each input **sub-folder** is one video. Its name gives the ID and note.
- **Parts:** every `.mp4` in it except hidden `._*` files, in natural order (`localeCompare` with `numeric: true`), **keeping their names**.
- **Skipped:** no ID; no `.mp4`; more than 20 parts; an ID an earlier folder had.
- Loose top-level `.mp4` files are ignored in VR mode.
- **Rollback:** parts already moved go back, last first. If a move-back fails, the output folder is kept and the Log says where the video is.

---

## 6. Integration contract with the Video Library intake

The intake is a separate step: Video Library → Intake → *from a folder that contains meta data*. It reads the prepared folder as follows:

| It reads | Becomes |
|---|---|
| Folder name `ID [Studio] - Title` | ID; the title if ` - …` is present (preparation writes plain `<ID>`, so the `.nfo` title is used) |
| every top-level `.mp4` (natural order) | the parts (max 20) |
| `<ID>.nfo`, else the folder's only `.nfo` | `title`; `plot`/`tagline`/`genre`/`actor` as `key = value` description lines; genres as **tags** (through the Intake Tag rules); actors; **`<personal_note>` as the Personal note** (cut to 2000 characters, with a note on the form) |
| `<ID>.jpg`, else `fanart.jpg` | the thumbnail (shrunk to 640) |
| **`<ID>_SS_##.jpg`/`.jpeg`** (any case, at most 3, by number) | the **screenshots** (shrunk to the screenshot size); **both Autopilots grab no frames** when there are any |

**Titles** are cut to 400 characters (`fitVideoTitle`); a cut never splits a character in half.

**Whether a video is VR** is decided by the intake, not by preparation: from the video headers, or from file names (`fileNameLooksVr`, which matches IDs such as `DEVR-` or `SIVR-`).

---

## 7. Diagnostics (Code Tester → Video source check, `check-r18` CLI)

- **What it walks**, for any source:
  - DNS;
  - TCP to port 443 over **IPv4 and IPv6 separately**;
  - TLS;
  - the home page;
  - the first page a lookup asks (Jav321 has none, since its search is a POST);
  - the tool's **own** lookup, with every request it made listed;
  - the cover download.
- **Every step runs**, even after a failure.
- **Reply classification:** json, age-wall, cloudflare-challenge, cloudflare-block, proxy-block, html, empty, other.
- **The diagnosis** names the first broken link:
  - DNS;
  - no connection;
  - a proxy's block page;
  - an age wall;
  - blocked (Cloudflare);
  - 429;
  - TLS;
  - **connects but never answers**, the live symptom on the NAS;
  - 5xx.
- **Telling headers** kept: `server`, `cf-ray`, `cf-mitigated`, `cf-cache-status`, `retry-after`, `x-ratelimit-*`, `content-type`, `location`, `via`.
- **CLI:** `npm run cli -- check-r18 --source javbus --id ADN-574`. Run it **on the server**: a laptop behind a corporate proxy or VPN proves nothing (it gets "Web Site Blocked").

---

## 8. Moving it into another project

1. **Copy `src/lib/video-metadata/` as is.**
   - It needs `zod` (v4 syntax: `z.enum`, `.nullish()`, `safeParse`) and `cheerio` ^1.2.
   - Node ≥ 20, for global `fetch`, `AbortSignal.timeout` and `fs.copyFile` with `COPYFILE_FICLONE`.
   - The path alias `@/` is used only for `@/lib/video-library` in one test; swap that test's `parseVideoNfo` import or drop the round-trip test.
2. **Copy `src/lib/video-prep/` and replace its host-app imports:**
   - `guessVideoCodeFromFileName`, `guessDescriptionFromFileName`: copy the regexes in §5.1.
   - `VIDEO_MAX_PARTS`, `VIDEO_PERSONAL_NOTE_MAX`: constants (20 and 2000).
   - `resolveInsideRoot`: `path.resolve` the candidate against the root and refuse anything not equal to the root or under `root + path.sep`.
   - `listChildFolders`: `readdir(withFileTypes)`, folders only, skipping dot-folders and NAS system folders (`@eadir`, `#recycle`, `@recycle`, `#snapshot`, `$recycle.bin`, `system volume information`).
   - `errorCode`: `(error as NodeJS.ErrnoException)?.code`.
   - The root setting (`root.ts`, `settings.ts`): read from your own config.
   - `JpegConverter`: any `{ shrinkToJpeg(image, maxEdge) }`. With sharp: `sharp(buf).rotate().resize({width:maxEdge,height:maxEdge,fit:"inside",withoutEnlargement:true}).jpeg({quality:85}).toBuffer()`. Import sharp lazily, so a broken native install fails one picture, not every page.
3. **Wire it** (see `src/lib/wiring.ts`):
   ```ts
   const clients = { r18dev: new FetchMetadataHttp(1000), libredmm: new FetchMetadataHttp(1000),
                     javbus: new FetchMetadataHttp(1000), jav321: new FetchMetadataHttp(1000),
                     covers: new FetchMetadataHttp(1000) };
   const deps: VideoPrepDeps = {
     files: new NodeVideoPrepFileStore(),
     source: new FallbackMovieSource([
       new R18DevSource(clients.r18dev), new LibredmmSource(clients.libredmm),
       new JavbusSource(clients.javbus, "en"), new Jav321Source(clients.jav321),
     ]),
     covers: createImageFetcher(clients.covers, yourJpegConverter),
   };
   await prepareVideos({ inputPath, outputPath, cleanUpInput: true, vrMode: false, downloadScreenshots: true },
                       root, deps, reporter);
   ```
   - `reporter` is `{ log(level, text), progress(done, total), shouldStop() }`.
   - For a background run with a live log, reuse `run.ts` and `run-registry.ts`. The registry holds 5000 lines, one run at a time, pinned on `globalThis`.
4. **The prefix table:** keep `content-id-prefixes.data.ts`, or regenerate it with the script from Javinizer's `.tsv.gz`. Ship it as an imported module, not a runtime-read file, if your bundler only traces imports.
5. **Tests:** copy the `*.test.ts` files, `fixtures/` and `fake-http.ts`. They need Vitest. In MyHomeBase they run with `--pool=vmThreads`, because the default pool broke after Vitest 5.1.2.
6. **If the target app has its own intake,** implement the §6 contract: read `<personal_note>` and `<ID>_SS_##.jpg`, and skip frame grabbing when screenshots exist.

---

## 9. Tests worth knowing about

| Suite | Proves |
|---|---|
| `movie-id.test.ts` | Javinizer's same-video table (47 cases) and picker cases (9), both directions |
| `challenge.test.ts` | Javinizer's Cloudflare table (39 cases), plus the JavBus wall and proxy pages |
| `content-id.test.ts` | Candidates, core match, the bundled table (24,271 rows; `abp → 118`) |
| `sources/r18dev*.test.ts` | Parse of Javinizer's recorded replies; the lookup order; stopping on 403/429/5xx |
| `sources/libredmm.test.ts` | The full reply; 202 polling with clamped `Retry-After`; the `works[]` loop guard; status → kind mapping |
| `sources/javbus.test.ts`, `jav321.test.ts` | Javinizer's **hand-made** pages, search order, walls, different-video refusal |
| `fallback-source.test.ts` | Fall-through, breaker trip and reset, `exhausted`, `alternatives` |
| `video-prep/prepare.test.ts` | Move/copy, rollback, VR mode, screenshots, cover fallback, Stop, give-up |
| `code-test/r18-*.test.ts` | Each diagnosis, including "connects but never answers" and the JavBus age wall |

**Caveat:** the JavBus and Jav321 tests use Javinizer's own small hand-made pages, not captured live pages. They prove the port matches Javinizer's rules, not that the sites still look that way. Check the live sites with the Code Tester check.

---

## 10. Known gaps and follow-ups

- **Unverified live:**
  - JavBus `/en/` titles (probably Japanese);
  - whether `awsimgsrc.dmm.com` is reachable from the NAS;
  - Btrfs reflink cloning on the NAS volume.
- **Pacing:** 1 request/second per source. A planned change (5–7 s with jitter, 30/60 s backoff on 429/403/reset, and a SQLite cache table `tol_video_metadata_cache` keyed by video ID) was designed but not built. See the conversation of 2026-12-23.
- **No per-field merge:** a fallback source's thinner data is used as is.
- **Screenshots** come only from the finding source; there's no screenshot fallback to other sources.
- **FC2, uncensored date IDs and T28** aren't recognised in file names.
- **CLI defaults differ from the screen:** clean-up is off unless `--clean-up true`; screenshots are on unless `--screenshots false`.
