# Javinizer-Go → MyHomeBase: architectural evaluation and porting plan

**Status:** the evaluation below was written first. Since then a cut-down slice of it
was built as **Tools → Video Library Preparation** (2026-12-22): no Phase 1 matcher, the
`.nfo` writer with `<personal_note>`, the cover as `fanart.jpg`, the intake-folder
builder of Phase 3a, and Phase 3a's reader changes (the Video Library fills the Personal
note from `<personal_note>`). On 2026-12-23 Phase 5's first fallback sources joined
r18.dev as a **fallback chain** (first source that finds the video wins; a circuit
breaker per source): **libredmm**, **JavBus** and **Jav321**, with Javinizer's
`MovieIDPicker` same-video rules and Cloudflare detection. See `src/lib/video-metadata`,
`src/lib/video-prep` and `modules.md`. Still unbuilt: the full ID matcher, the per-field
merge across sources, DMM direct / JavLibrary / JavDB, the in-app "Fetch metadata"
button, and the 5-second pacing and scrape cache planned on 2026-12-23.
**Source studied:** `C:\git\ref-javinizer-go`, about 1,300 Go files. It is MIT-licensed, so keep its copyright
notice in the header of every ported file.
**Target:** the Video Library module (`src/lib/video-library/`) of this app.
**Date:** 2026-12-22

Paths written as `internal/...` refer to the Go repo. Paths written as `src/...` refer to this repo.
Line numbers in the Go repo are approximate.

---

## 0. The one-paragraph answer

Javinizer's core is a pipeline: **filename → video ID → scrape N sources → merge → `.nfo` + cover/poster
→ rename/move**. The Video Library already does the first step (with a much weaker ID guesser) and the
last step (with its own layout, which Min decided on and which differs from Javinizer's). Its
"Intake from a folder that contains meta data" path (`src/lib/video-library/folder-intake.ts`) already
reads what Javinizer writes: a `<ID> [<Studio>] - <Title>` folder holding `<ID>.nfo`, a cover and the
video. That folder name is Javinizer's default `folder_format`.

So the job is not to port Javinizer. It is to port **the middle**: the ID matcher, two or three
scrapers, the merge, the `.nfo` writer and the poster crop. That middle plugs into the existing intake
and Autopilot. Javinizer's organizer, template engine, undo history, API server, TUI, desktop app and
web UI are **not** ported, because MyHomeBase already has an equivalent of each, or doesn't need it.

The recommended data source is **r18.dev's JSON API**. It is Javinizer's default and its only scraper
enabled out of the box. It is free, needs no key and has no anti-bot wall. **libredmm** (JSON) is the
second source. The Cloudflare-walled HTML sites (JavLibrary, JavDB) and DMM itself (geo-blocked to
Japan) are deferred. They are optional later work behind a self-hosted FlareSolverr, or are left to
the Javinizer binary as a sidecar.

---

## 1. Core pipeline breakdown

### 1.1 Filename parsing and video-ID normalization

**Files:** `internal/scanner/scanner.go`, `internal/matcher/{matcher,remaster,multipart}.go`,
`internal/remasterid/remasterid.go`, `internal/r18devdump/content_id_candidates.go`,
`internal/scraper/dmm/helpers.go`, `internal/scraperutil/movie_id.go`. Matcher plus remaster plus
tests come to about 3,750 lines.

**Scanner** (`file_matching` config):
- Extensions are `.mp4 .mkv .avi .wmv .flv`.
- `min_size_mb` is 0.
- Exclude globs are `*-trailer*` and `*-sample*`. They are case-sensitive `filepath.Match` patterns.
- The walk is recursive and never follows symlinks.
- MyHomeBase's `listIntake` (top level only, video extensions) already covers this. **Do not port the
  scanner.** Add the two exclude globs to the intake listing if trailers or samples turn up there.

**Matcher: a heuristic engine, not one regex.** This is the most important finding for the plan.
- A custom regex exists (`([a-zA-Z|tT28]+-\d+[zZ]?[eE]?)(?:-pt)?(\d{1,2})?`), but `regex_enabled` is
  **false** by default.
- The real work is `matchBuiltin`, a single large case-insensitive alternation built from named
  fragments. Section 5 of `matcher.go`, around lines 75-89, holds `channelContentIDPattern`,
  `dmmEditionSuffixPattern`, `idTailBoundary`, `hyphenLabelPattern` and `uncensoredStudioPattern`.
- **Which capture group matched decides how the ID is normalized.** Port the alternation group by
  group, in order.

The pipeline, in order:
1. Strip the extension, and a second media extension if there is one (`.mp4.mkv`).
2. **Strip release-site prefixes, recursively.**
   - `hhd800.com@`, `[hhd800.com][jav101.com]` and `jav101.com-` go.
   - A TLD list of about 25 entries drives this (`com|net|org|cc|tv|…|live`).
3. Reject the following:
   - WhatsApp names, `(?i)^(?:vid|img)-\d{8}-wa\d{4}`.
   - A trailing `[CRC32]` / `(CRC32)` and YouTube-style ids.
4. Un-fuse an embedded resolution (`MFYD4K-224` → `MFYD-224`), but only when `MFYD` is a known series.
5. Normalize fused remaster names (`RCT156HDvol2` → `RCT-156HD-vol2`).
6. Skip leading codec/quality tokens (`x265`, `WEB2160`).
7. Run the builtin alternation. `vetoBuiltinCandidate` throws a candidate out and the scan resumes past
   it. Vetoes cover:
   - quality and codec spans (`x264`, `web-dl`, `dts-hd`…) and codec labels;
   - camera names (`gopr\d{4}`, `dsc[0nf]\d{4}`, `pxl-20…`);
   - invalid MMDDYY dates and resolution prefixes (`720 IPX 535`);
   - domain TLDs and sub-prefix stopwords (`hd`, `cd`, `pt`, `rip`, `sub`, `fhd`, …).
8. Fall back in this order: raw DMM content-ID (`118abp00420`, `h_1472smkcx003`), then a
   catalog-verified match, then a separated-label match (`MIDE.123` → `MIDE-123`). The last one only
   applies when the series is known or written all-caps.
9. If the file stem yields nothing, use the **parent folder's name** and take the part number from
   the file (`/IPX-535/cd1.mp4` → `IPX-535`, part 1).

**Normalization rules:**

| Input shape | Output |
|---|---|
| `FC2-1178700`, `FC2PPV1178700`, `FC2_PPV_1178700` | `FC2-PPV-1178700` |
| `heyzo_hd_1140` | `HEYZO-1140` (the `hd/lt/sd/fhd/uhd/4k` infix is dropped) |
| `carib 050317 423` | `CARIB-050317-423` |
| `1pondo.120419.001` | `1PONDO-120419_001` (`1pon/10mu/paco/mura` use `_`; `carib` uses `-`) |
| `1000-GIRI-130225-SAYA` | `1000GIRI-130225-SAYA` |
| `T-28-567` | `T28-567` |
| `259-LUXU-1683`, `259 LUXU 1683` | `259LUXU-1683` |
| `Tokyo-Hot-n1234` | `N1234` |
| `RCT-156-HD-vol2` | `RCT-156H`, part 2 (remaster marker `HD` folds to `H`) |
| `IPX535` | `IPX535`. **Javinizer inserts no hyphen and adds no zero-padding.** |

The last row matters here. MyHomeBase's `guessVideoCodeFromFileName` **does** insert the dash
(`SIVR00123` → `SIVR-00123`), and the library layout depends on it: `videoCodePrefix` needs a `-` to
file `IPX-535` under `JAV/IPX/`. The port must keep a MyHomeBase-specific last step:
**plain letters followed by digits become `LETTERS-DIGITS`**. See open question Q3.

**Display ID and DMM content ID.** This logic lives in the scrapers, but it belongs in the ID module:
- **Display → content:** lowercase, drop `-`, strip any numeric or `h_NNN` prefix, then pad the number
  to 5 digits (`ABP-420` → `abp00420`).
  - Exception: with no hyphen, a 4–6 letter series and a 3–4 digit number are kept as they are
    (`oreco183`).
- **Content → display:** strip the prefix, uppercase, trim leading zeros, then pad to 3 digits
  (`118abp00420` → `ABP-420`).
- **Candidate content IDs** come from an embedded table, `internal/r18devdump/content_id_prefixes.tsv.gz`.
  - It is 100 KB gzipped with **24,271 rows** (verified).
  - Each row is `series<TAB>prefixes`, for example `abp → 118` and `ipx → "",4,5,6,7,9,77,88`.
  - An unknown series gets `["", "1"]`.
  - Each candidate is `prefix + series + %05d` and `prefix + series + %03d`.
  - **Copy this file verbatim.** Both the matcher and the scrapers need it.
- **Same-ID grading** (`MatchMovieID`) returns Exact, PrefixMissing, SuffixDiffers, Unknown or Conflict.
  - It ignores case, separators, zero padding and `hd`/`h`.
  - `LUXU-1500` matches `259LUXU-1500`.
  - Every scraper uses it to reject a result that is a different movie. That is cheap and important.

**Multi-part detection** (`multipart.go`): the text after the ID is tested against these patterns,
in order:

| Pattern | Example | Suffix | Type |
|---|---|---|---|
| `pt\|part` + 1–2 digits | `-pt2` | `-pt2` | explicit |
| bare 1–2 digits | `-1` | `-1` | explicit |
| `cd\|disc\|disk\|vol` + 1–2 digits | `-cd2` | `-cd2` | explicit |
| a single letter | `MDB-087A` | `-A` (A=1 … Z=26) | letter |
| a letter followed by tags | `SVFLA-001a-4k` | `-A` | letter |
| trailing `[-_.]\d{1,2}` | `Vol.2` | `-2` | trailing |

- Release tags may sit between the ID and the part marker: `[4K]`, `(Uncensored)`, `-C`, `1080p`,
  `x265`, `【無修正】`.
- Part 0 and 3-digit parts (`cd100`) are rejected.
- **Only the `explicit` type counts as multi-part on its own.**
- `letter` and `trailing` parts are confirmed only by **looking at the folder**
  (`ValidateMultipartInDirectory`):
  - at least 2 files with the same ID;
  - no duplicate part numbers;
  - no overlap with explicit parts.
  - A lone `ABW-121-C` stays single-part, and its `C` is a release tag.
- MyHomeBase's `siblingPartNames` / "select the other parts" already performs a directory-level step
  like this. The ported part detector replaces its weaker regex.

**Porting hazards** (Go RE2 → JS):
- `\s` is ASCII-only in RE2 but Unicode in JS. Use `[\t\n\f\r ]` for parity.
- One regex uses an inline `(?i:...)` group. Check that the NAS's Node supports regex modifiers, or
  rewrite the group by hand.
- Go indexes strings by byte and JS by UTF-16 code unit. Byte-offset arithmetic must be rechecked for
  full-width input. The Go tests cover full-width cases, so port those tests.
- Go's `FindStringSubmatchIndex` maps to the JS `d` flag (`match.indices`). The code branches on which
  group matched, so **keep group order identical**.
- RE2 has no lookarounds or backreferences, so every pattern compiles in JS unchanged.

### 1.2 Scraper architecture and data sources

**Interface** (`internal/models/scraper.go:199`):

```go
type Scraper interface {
    Name() string
    Search(ctx context.Context, id string) (*ScraperResult, error)
    GetURL(ctx context.Context, id string) (string, error)
    IsEnabled() bool
    Config() *ScraperSettings
    Close() error
}
```

- **Optional extras:**
  - `URLHandler`: paste a URL instead of an ID.
  - `ScraperQueryResolver`: a per-site ID rewrite, such as FC2's.
  - `ContentIDResolver`: DMM only.
  - `ImageOnlyScraper`: xcity and avchannel, which supply covers only.
- **Registration:** each `internal/scraper/<name>/module.go` registers a constructor, defaults, a
  priority and the UI options.
- **Every scraper returns one flat `ScraperResult`:**
  - source, sourceUrl, language, id, contentId;
  - title, originalTitle, description;
  - releaseDate, runtime (minutes), director, maker, label, series;
  - rating {score, votes};
  - actresses [{dmmId, firstName, lastName, japaneseName, thumbUrl}];
  - genres[], posterUrl, coverUrl, shouldCropPoster, screenshotUrls[], trailerUrl, translations[].

**One scrape** (`internal/scrape/query.go`):
1. Pick the enabled scrapers in priority order.
2. Optionally pre-resolve a DMM content ID.
3. Fan out in parallel, at most `NumCPU` at once, under a **180 s per-movie budget**.
4. Each scraper builds or looks up its detail URL, fetches it, parses it, and then **rejects the result
   if `MatchMovieID` says it is a different movie**. That outcome becomes not-found.
5. A scraper on a "not found" with a rewritten query retries once with the raw ID.
6. A **circuit breaker** skips a scraper for 60 s after 2 consecutive `unavailable` failures.
7. `fallback_only` scrapers (mgstage) run only when every primary scraper came back empty.
8. The results are merged (§1.3).

**Error kinds:** `not_found`, `blocked` (401/403/451 or Cloudflare), `rate_limited` (429),
`unavailable` (5xx, timeouts), `no_metadata_source`, `unknown`. Keep these exact names. The Javinizer
CLI's JSON error envelope uses them too, which lets the sidecar and the native code share one result
type.

**HTTP client:**
- It uses `go-resty` over `net/http`. There is **no TLS fingerprinting**: no utls, no tls-client.
  Javinizer does not try to pass as a browser at the TLS level, so neither does the port.
- **Timeout:** 30 s per request.
- **Retries:** resty retries only transport errors. 429 and 5xx are retried only inside r18dev and
  libredmm, with backoff of `2^n` seconds capped at 60 s, honouring `Retry-After`.
- **User-Agent:**
  - The default is a Chrome 133 UA string.
  - **r18dev sends an honest `Javinizer (+https://github.com/javinizer/javinizer-go)`.** The port
    should send `MyHomeBase/<version> (self-hosted personal library)`, the same courtesy the Songfacts
    and LRCLIB clients extend.
- **Header presets:** HTML (`Accept: text/html…`, `Accept-Language: en-US,en;q=0.9`) and JSON
  (`Accept: application/json…`).
- **Static age-gate cookies:**
  - DMM: `age_check_done=1; cklg=ja`
  - JavBus: `age=verified; dv=1; existmag=mag`
  - MGStage: `adc=1`
- The user-configurable `cookies` map exists in config but **no scraper reads it**. Javinizer has no
  `cf_clearance` support.
- **Proxy:** named profiles, http/https/socks5/socks5h, global or per scraper, plus a separate proxy
  for image CDNs. An invalid proxy config silently falls back to a direct connection.
- **Charset:** EUC-JP and Shift_JIS pages (caribbeancom, dlgetchu, tokyohot…) are decoded with
  `x/net/html/charset`.
- **Image Referer:** chosen per CDN host. `*.dmm.*` gets `https://www.dmm.co.jp/`, javdb and jdbstatic
  get `https://javdb.com/`, and so on.

**Rate limiting** (`internal/ratelimit/limiter.go`):
- It enforces a **fixed minimum gap** between requests per scraper. It is not a token bucket and
  allows no burst.
- `Cooldown(wait)` pushes the next slot out after a 429/503.
- The default gap is 1000 ms for every HTML site. **r18dev and DMM default to no gap**; port r18dev
  with 1000 ms anyway.

**Anti-bot handling:**
- `internal/challengedetect` only **detects** Cloudflare challenge and block pages, using markers such
  as `cf_chl_`, `/cdn-cgi/challenge-platform/`, a "just a moment" title with a corroborating marker,
  and `cf-error-details` with a ray id.
- It never bypasses anything itself. There are two bypass paths:
  1. **FlareSolverr**, a self-hosted Docker service at `http://localhost:8191/v1`.
     - It is wired into **only javlibrary and javdb**.
     - The client tries a direct GET with the stored session cookies first. On a challenge or any
       non-200, it calls FlareSolverr (`sessions.create`, then `request.get`) and keeps the cookies it
       returns.
     - The option is shown for javbus and jav321 but does nothing there.
  2. **chromedp**, headless Chrome, for DMM's JavaScript-rendered `video.dmm.co.jp` only. It renders
     the page; it does not beat Cloudflare.

**The sources:**

| Source | Kind | How it finds the movie | Blockers | Port difficulty |
|---|---|---|---|---|
| **r18dev** (prio 100, **the only one on by default**) | **JSON API**, `https://r18.dev/videos/vod/movies/detail/-/combined=<content_id>/json` | Tries ID variations, then content-ID candidates, then a fuzzy fallback | None. Honest UA; respects `Retry-After` | **Low–Med.** The JSON is easy; ID variations and remaster handling are about 400 lines |
| **libredmm** (95) | **JSON API**, `https://www.libredmm.com/api/v1/movies/<id>` | Direct lookup; a `202` means "processing", so poll with `Retry-After` | None | **Low** |
| dmm (90) | HTML, JSON-LD and GraphQL | Content-ID resolution with a DB cache, search ranking, rental prefixes | **Geo-blocked outside Japan**; SPA pages need headless Chrome | **High**, about 2,900 lines. **Don't port.** r18.dev already mirrors DMM data |
| javlibrary (80) | HTML, mostly regex | Search page, then detail page | **Cloudflare**; needs FlareSolverr | Med–High |
| javdb (75) | HTML (goquery) | Search, ranked by `.uid`, then detail page | **Cloudflare**, country blocks | Med–High, about 1,130 lines |
| javbus (70) | HTML | Search, then detail page | Age cookie; driver-verify page | Low–Med |
| jav321 (65) | HTML (POST search) | POST of form field `sn=<id>` | None | Low |
| mgstage (55) | HTML | Guesses numeric prefixes (`200, 259, 300, 326…`), then falls back to search | `adc=1` cookie | Low–Med |
| tokyohot, caribbeancom, fc2, aventertainment, dlgetchu | HTML | Direct URL from the ID shape, or search | EUC-JP on some | Low each (uncensored and amateur studios) |
| javstash (10) | **GraphQL** | `searchScene(term)` | **Needs a user API key** | Low |
| xcity, avchannel (5) | HTML, cover only | Search | None | Low; optional higher-resolution covers |

### 1.3 Metadata aggregation and priority rules

**Files:** `internal/aggregator/aggregate.go` (392 lines), `actress_merger.go` (145 lines),
`priority.go`, `genre_processor.go`.

**Priority resolution for each field:**
1. The per-field list (`metadata.priority.<field>`) if it is non-empty.
2. Otherwise the global `metadata.priority.priority`.
3. Otherwise `scrapers.priority`.

A per-field list **replaces** the global one. It is not merged with it. The default global order is
`r18dev, libredmm, dmm, javlibrary, javdb, javbus, jav321, mgstage, tokyohot, aventertainment,
caribbeancom, dlgetchu, fc2, javstash, xcity, avchannel`. Every per-field list defaults to empty.

| Field kind | Rule |
|---|---|
| Scalars (title, originalTitle, description, director, maker, label, series, id, contentId, coverUrl, posterUrl, trailerUrl) | **First non-empty value** in priority order |
| `runtime` | First value > 0 |
| `releaseDate` | First non-null value; `year` is derived from it |
| `rating` | First score > 0 that lies in [0.1, 10]. An out-of-range score is skipped with a warning |
| `shouldCropPoster` | Taken from whichever source won `posterUrl` |
| **`genres`** | **First source with any genres wins the whole list. It is not a union.** Each genre then goes through word replacement, genre replacement, trim, ignore list, and case-insensitive dedup |
| `screenshots` | The first source with at least one URL wins the whole list |
| **`actresses`** | **A union across all sources** (details below) |
| `id` | Remaster tails (`H`, `HD`, `AI`) are folded back to the display ID |

**Actress union rules:**
- Two entries are the same actress when their DMM IDs match. Otherwise compare a name key: NFKC,
  lowercased, whitespace collapsed, built from the Japanese name, then "First Last", then "Last First".
- On a match, the earlier (higher-priority) source keeps its values. Later sources only fill fields
  that are still empty.
- Actresses with a DMM ID come first. "Unknown" entries are dropped.

**Other rules:**
- **Ignore genres:** an entry is treated as a regex if it looks like one (`^`, `$`, `\`, `[`, `(`, `|`,
  …); otherwise it must match exactly.
- **Required fields:** when any listed field is missing, the merge fails. The list is empty by
  default.
- **`fieldSources`:** a map from each field to the source that won it. **Keep it.** It is cheap and
  tells the form "title from r18dev, genres from libredmm".

**Fit with MyHomeBase:** the genre post-processing above is what **Meta Data → Intake Tag parsing**
(`applyIntakeTagRules`, migration 0215) already does for `.nfo` genres. Feed the merged genres through
those existing rules rather than porting Javinizer's genre and word replacement tables.

### 1.4 Media and file operations

**Cover and poster** (`internal/imageutil/{poster,crop,screenshot,poster_fallback}.go`):
- **DMM URL upgrades:**
  - `…ps.jpg` → `…pl.jpg`, the large cover.
  - `pics.dmm.co.jp/…/<cid>pl.jpg` → `https://awsimgsrc.dmm.com/dig/{digital/video|digital/amateur|mono/movie}/<cid>/<cid>pl.jpg`,
    a higher-resolution copy (800×501 → 2184×1368 in the code comment).
- **Choosing the poster:**
  1. Probe the awsimgsrc `…ps.jpg`, decoding the header only and reading at most 256 KB.
  2. If it is at least **600×800**, use it as the poster.
  3. Otherwise crop the poster from the cover.
- **Crop math** (verified, `crop.go:57-90`). There is no face detection.
  - **Landscape** (`w/h > 1.2`): `left = floor(w / 1.895734597)`, `top = 0`, `right = w`, `bottom = h`.
    That keeps the **right ~47.25 %** of the cover, which on a DMM jacket is the front cover.
  - **Otherwise:** a centred 2:3 crop. When `w/h > 2/3`, `cropH = h` and `cropW = floor(h·2/3)`;
    otherwise `cropW = w` and `cropH = floor(w·1.5)`.
  - Optional downscale to `max_poster_height`, then JPEG **quality 95**.
  - The other fallback modes are `center` and `fit` (letterboxed on RGB 32,32,32). Pixel cap: 16 MP.
- **Placeholder ("NOW PRINTING") detection:**
  1. Send a HEAD request. If `Content-Length ≥ 10 KB`, the image is real.
  2. Otherwise download it, take its SHA-256 and compare against the known DMM placeholder hash
     (`efea457c…75d8`) plus any user hashes.
- **Image validation:** sniff the magic bytes (JPEG, PNG or WebP only), check the dimensions and the
  total pixel budget, then decode fully.
- **Screenshots:** DMM `<cid>-N.jpg` → full-size `<cid>jp-N.jpg`. The discovery probe sends HEAD
  requests for `-1` to `-50` until the first miss.
- **Downloads:**
  - Retried twice on 408/429/500/503/504, with exponential backoff (100 ms → 10 s).
  - Stall timeout of 120 s.
  - The Referer is chosen per host.

**Output names (Javinizer defaults):**

| Asset | Template | Example |
|---|---|---|
| Poster | `<ID><IF:MULTIPART>-pt<PART></IF>-poster.jpg` | `IPX-535-poster.jpg` |
| Fanart (the cover) | `<ID><IF:MULTIPART>-pt<PART></IF>-fanart.jpg` | `IPX-535-fanart.jpg` |
| Trailer | `<ID>-trailer.mp4` | |
| Screenshots | `extrafanart/fanart<INDEX>.jpg` | `fanart1.jpg` |
| Actress images | `.actors/<ACTORNAME>.jpg` | |

There is no `folder.jpg`.

**`.nfo` schema** (`internal/nfo/types.go`, `transform.go`): a Kodi `<movie>` document, written with
2-space indent and the header `<?xml version="1.0" encoding="UTF-8"?>`.

- **Elements, in emission order:**
  - `title`, `originaltitle`, `sorttitle` (always the ID), `id`
  - `uniqueid type="contentid" default="true"`
  - `plot`, `tagline`, `runtime` (minutes), `year`
  - `releasedate` and `premiered` (both `YYYY-MM-DD`)
  - `ratings/rating name=<source> max="10" default="true"` holding `value` and `votes`
  - `director`
  - `actor*`, each holding `name`, `altname`, `role`, `order` and `thumb`
  - `credits`, `studio` and `maker` (both the maker), `label`
  - `set/name` (the series), `genre*`, `tag*`
  - `thumb aspect="poster"` (the **remote** cover URL)
  - `fanart/thumb*` (screenshot URLs), `trailer`
  - optionally `fileinfo/streamdetails` and `originalpath`
- **Actor names** are "First Last" by default; the Japanese name goes in `<role>` when
  `alt_name_role` is set.
- **Media servers** find the local poster and fanart by file name, not through the `.nfo`.
- **Not ported:** `<javinizer-credit>` elements, and the five-strategy merge into an existing `.nfo`.
- The reference fixture is `internal/nfo/testdata/sample_kodi.nfo`. MyHomeBase's `parseVideoNfo`
  already reads `title`, `plot`, `tagline`, `genre` and `actor/name` from it.

**Organizer and templates** (`internal/template/engine.go`, `internal/organizer/`):
- **Template tags:**
  - Simple values: `<ID>`, `<CONTENTID>`, `<TITLE>`, `<ORIGINALTITLE>`, `<STUDIO>`/`<MAKER>`,
    `<LABEL>`, `<SERIES>`, `<YEAR>`, `<RUNTIME>`, `<RATING>`, `<FILENAME>`, `<RESOLUTION>`,
    `<FIRSTNAME>`, `<LASTNAME>`.
  - Tags with a modifier: `<RELEASEDATE:YYYYMMDD>`, `<GENRES:delim>`, `<PART:2>`, `<PARTSUFFIX>`,
    `<ACTORS:JA,DELIM=|>`.
  - Conditionals: `<IF:MULTIPART>…<ELSE>…</IF>`, which cannot be nested.
- **Default layout:**
  - `folder_format` is `<ID> [<STUDIO>] - <TITLE> (<YEAR>)` (verified in the config example).
  - `file_format` is `<ID><IF:MULTIPART>-pt<PART></IF>`.
  - `subfolder_format` is `[<ID>]`.
  - `max_title_length` is 100 (CJK titles are cut hard; others at a word boundary, plus `...`).
  - `max_path_length` is 240, measured in bytes.
- **Sanitizing:**
  - In file names, `/` and `\` become `-`; in folder names they become `_`.
  - `:` becomes ` -`, `*` and `?` are removed, `"` becomes `'`, `<` `>` become `(` `)`, and `|`
    becomes `-`.
  - Windows reserved names get a `_` prefix.
- **Moving files:**
  - Copy is the default; `move_files` switches to move.
  - A move is a rename, falling back to copy and delete across volumes (EXDEV).
  - Collisions `fail` by default. There is no automatic "keep both".
- **Undo:** every operation is logged (`BatchFileOperation`) with an `.nfo` snapshot so a batch can be
  reverted. Behind it sits about 5,000 lines of staging, identity-proof and crash-recovery machinery
  (`internal/workflow`, `internal/history`, `internal/fsutil`).

**Fit with MyHomeBase:** **don't port the organizer, the template engine or the undo history.** The
library layout (`CATEGORY/PREFIX/CODE.mp4`, a `-partN` suffix, `-2` on a clash, the thumbnail and
screenshots beside the video, the `.nfo` named like the video) was decided with Min and is implemented
in `library-layout.ts`. Filing moves already roll back on failure, and the recycle bin covers "undo".
The one piece worth taking is the **title truncation rule** (CJK hard cut, otherwise a word-boundary
cut), if scraped titles turn out to overflow `VIDEO_DESCRIPTION_MAX_LENGTH` or the title limit.

---

## 2. Codebase fit and dependencies

### 2.1 What exists here, and what the port must respect

- **Stack:**
  - Next.js 16 App Router and React 19.
  - TypeScript `strict: true`, `moduleResolution: bundler`, `@/* → src/*`.
  - `zod` 4, `better-sqlite3`, `sharp` 0.35 (already a dependency), Vitest 5.
  - Node v26 on the dev machine. Check the NAS's Node with `node -p process.versions` before relying
    on any newer Node API (see §2.3).
- **Layering** (`ARCHITECTURE.md`, `CLAUDE.md`):
  - All logic lives in `src/lib/`, which imports nothing from `react` or `next`.
  - Use-cases depend on `ports.ts` interfaces, which `src/lib/wiring.ts` binds to real
    implementations; tests bind them to fakes.
  - Each module has one front door, `index.ts`.
  - Every use-case is reachable from both the web app and the CLI (`src/cli/video-library.ts`).
  - Every server action calls `requireModuleAccess("video-library")` on its first line.
- **Existing HTTP-client pattern:**
  - `src/lib/music/songfacts-client.ts` and `songfacts-parse.ts` show the shape: an honest UA, a
    per-call timeout via `timeoutSignal` from `@/lib/settings/http-timeout`, and a **pure parse
    function kept apart from the fetch**, tested against a saved fixture with no network.
  - Songfacts deliberately avoids `cheerio`. The port follows the same split.
- **Concurrency:** `src/lib/shared/concurrency.ts` already provides `createConcurrencyLimit(n)`, so
  there is no need for `p-limit`.
- **Video Library seams the port plugs into:**
  - `library-layout.ts`
    - `guessVideoCodeFromFileName` is a simple letters-digits regex that the ported matcher replaces.
    - `siblingPartNames` and the filing layout stay.
  - `folder-intake.ts`
    - `parseIntakeFolderName` already parses Javinizer's default folder name.
    - `parseVideoNfo` and `describeVideoNfo` turn a `.nfo` into the form's title, description, tags
      and actors.
    - `findRelatedFiles` finds `<ID>.nfo` and `<ID>.jpg`.
  - `intake-autopilot.ts` and `autopilot-filing.ts` (uncommitted, 2026-12-22)
    - The server-side Autopilot runs prefill → frames → file → pictures. A "scrape when there is no
      `.nfo`" step slots in after prefill.
  - `intake-tag-rules.ts`: genre → tag rewriting, already applied to `.nfo` genres.
  - `ports.ts`: `VideoLibraryFileStore.writeFile` and `VideoImageProcessor` (sharp), which the cover
    and poster writer reuse.
  - `settings.ts`: module settings with keys like `ffmpeg_path`. Scraper settings go here
    (enabled sources, order, an optional FlareSolverr URL), stored as blank strings, never NULL
    (`coding-guide.md` → *A settings value is blank, never NULL*).
- **Tables:** the Video Library owns the `vid_` prefix, and any new table uses it. The newest
  migration today is `0215_create_video_library_intake_tag_rules`.
- **Vitest:** per project memory, every test currently fails under the default pool since the 5.1.2
  bump. Run the new files with `npx vitest run src/lib/video-metadata --pool=vmThreads`.

### 2.2 Proposed placement

Add a **new library domain, `src/lib/video-metadata/`**. It has no UI module, no navigation and no
tables of its own. The Video Library depends on it, and it depends on nothing in the Video Library,
which keeps the module graph a DAG. Reasons for a separate domain:
- `video-library.ts` and `repository.ts` are already about 1,750 lines each.
- The matcher and scrapers are a self-contained concept, and they pass ARCHITECTURE.md's
  "package test": they could be lifted into their own package by changing only import paths.

```
src/lib/video-metadata/
  index.ts                  front door
  types.ts                  ScrapedMovie, SourceResult, ScrapeErrorKind, IdMatch, PartInfo
  schema.ts                 zod: scrape input, source settings, AND the r18dev/libredmm response
                            shapes (an API response is validated at the boundary, never trusted)
  id-patterns.ts            the regex fragments, ported verbatim with group order kept
  id-matcher.ts             matchVideoId(fileName, parentFolder?) -> IdMatch
  id-remaster.ts            remasterid + matcher/remaster.go
  id-parts.ts               DetectPartSuffix + validatePartsInFolder(names[])
  content-id.ts             display<->content, candidate generation, MatchMovieID grading
  content-id-prefixes.ts    loads the 24k-row table (gunzip once, memoised)
  aggregate.ts              per-field priority merge + fieldSources
  actress-merge.ts
  nfo-writer.ts             ScrapedMovie -> Kodi XML string (pure)
  poster-crop.ts            cropBoxFor(w,h,mode) -> {left,top,width,height} (pure math)
  dmm-urls.ts               ps->pl, awsimgsrc rewrite, screenshot jp-N (pure)
  challenge-detect.ts       isChallengePage(html) (pure)
  rate-limiter.ts           per-source minimum-gap limiter with cooldown
  ports.ts                  MetadataSource, MetadataHttp, ImageFetcher
  http.ts                   Node fetch adapter: UA, timeout, cookies, 429/503 + Retry-After retry
  sources/r18dev.ts         client (I/O)        sources/r18dev-parse.ts   (pure)
  sources/libredmm.ts       client (I/O)        sources/libredmm-parse.ts (pure)
  scrape.ts                 use-case: scrapeMovie(id, deps) -> fan-out, breaker, aggregate
  fixtures/                 matcher cases (JSON, harvested from the Go tests) and recorded
                            API responses (r18dev/libredmm JSON) for the parse tests
  *.test.ts                 colocated, success + failure paths
```

**What changes in the Video Library:**
- `prefill.ts` / `video-library.ts`: a `prefillFromScrape` use-case. It maps a `ScrapedMovie` onto
  the existing `IntakePrefill`, the way `.nfo` intake does today.
- `ports.ts` / `repository.ts`: a scrape-cache table (Phase 4).
- `settings.ts`: the source settings.
- `src/lib/wiring.ts`: register the sources.
- `src/cli/video-library.ts`: a `scrape` subcommand.

### 2.3 Libraries: Go package → Node replacement

The rule throughout: **prefer what Node and this repo already have**. Add a dependency only where it
earns its place. Every package named below is free and open source (MIT or Apache-2.0), and none
calls a paid or metered service.

| Need | Go | Recommendation | Notes |
|---|---|---|---|
| HTTP | `go-resty/resty` + `net/http` | **Node's built-in `fetch`** (undici is inside Node) | Timeouts through the existing `timeoutSignal`. Add the **`undici` package** only when proxies are needed (`ProxyAgent`); add **`fetch-socks`** for SOCKS5. Both are deferred to Phase 5 |
| Browser-like HTTP | — | **Do not add `got-scraping`** | Its value is browser-fingerprint headers and TLS. Javinizer itself uses neither, and they don't beat Cloudflare's managed challenge anyway. It is a heavy dependency for no gain on r18dev and libredmm |
| HTML parsing | `PuerkitoBio/goquery` | **`cheerio`**, but only from Phase 5 | Phases 1–4 need no HTML parser, because r18dev and libredmm are JSON. Once five or more selector-heavy HTML scrapers arrive, cheerio is worth the dependency; scoped regexes (the Songfacts convention) would not scale to them |
| EUC-JP / Shift_JIS | `x/net/html/charset` | **Built-in `TextDecoder("euc-jp")` / `("shift_jis")`** | Works on Node builds with full ICU, which is the default. Check on the NAS with `new TextDecoder("euc-jp")`; fall back to `iconv-lite` only if that throws. Phase 5 only |
| `.nfo` XML (write) | `encoding/xml` | **A hand-written serializer**, about 100 lines in `nfo-writer.ts` | The output is one fixed shape with three attributes, and the shared code already escapes entities. Use `xmlbuilder2` only if a later phase must *merge into* an existing `.nfo` while preserving unknown tags (and then `fast-xml-parser` for reading) |
| `.nfo` XML (read) | `encoding/xml` | **Keep `parseVideoNfo`** | It is already forgiving and tested |
| Images | `x/image` (decode, scale) | **`sharp`**, already a dependency, wrapped in `SharpVideoImageProcessor` | `sharp(buf).metadata()` for the 600×800 probe; `.extract({left,top,width,height}).jpeg({quality:95})` for the crop |
| Rate limit | custom `ratelimit` | **About 40 lines of our own** | A per-source minimum gap with `cooldown()`. Not `bottleneck`, which is more machinery than one rule needs |
| Concurrency | `x/sync/errgroup` | **`Promise.allSettled` + the existing `createConcurrencyLimit`** | |
| Prefix table | `compress/gzip` + embed | **`node:zlib` `gunzipSync`** | Ship the `.tsv.gz` as an asset (see Phase 1, "asset loading") |
| Unicode NFKC | `x/text` | **`String.prototype.normalize("NFKC")`** | |
| Globs | `filepath.Match` | **None** | Two fixed patterns become one regex |
| Headless browser | `chromedp` | **None.** DMM direct is not ported | Add `playwright` only if DMM's SPA ever becomes a requirement, which would be a separate decision |
| Cloudflare | FlareSolverr client | **A plain `fetch` POST to a self-hosted FlareSolverr** | `{cmd:"request.get", url, session, maxTimeout}`. Free and open source; a Docker container (Phase 5) |
| SSRF guard | `internal/ssrf` | **Not needed while no route fetches a user-supplied URL** | Scrape-from-URL or an image proxy would need one (a scheme check, DNS resolution, private-range block, IP pinned in an undici `lookup` hook, redirects re-checked). Out of scope |
| Config | YAML + viper-style structs | **Module settings** (`settings.ts`) | |
| SQLite | gorm + go-sqlite3 | **`better-sqlite3`** through `repository.ts` | |

---

## 3. Integration strategy: native port, sidecar, or skip

Javinizer offers two machine interfaces a Node app could call:

- **The CLI in JSON mode:** `javinizer scrape <ID> --scrapers <one> --output json` prints one raw
  `ScraperResult`, or `{"error":{"kind","message","status_code","retryable","temporary"}}` with
  exit code 1. It allows exactly one scraper and one ID per call, and does no aggregation.
- **The HTTP API:** `javinizer web` (Docker image `ghcr.io/javinizer/javinizer-go`, port 8765).
  `POST /api/v1/scrape` with `{id, selected_scrapers}` returns the **merged** movie, authorized by a
  Bearer token. It brings its own SQLite database, a first-run admin setup, and an
  allowed-directories list.

| Component | Native TS | Sidecar | Recommendation and why |
|---|---|---|---|
| ID matcher + parts + content ID | ✅ | ✗ (a process spawn per filename) | **Native.** It is pure, synchronous and called on every intake listing; a process per file is absurd. The risk is fidelity, and the Go test tables, harvested into fixtures, are the remedy |
| r18dev, libredmm | ✅ | possible | **Native.** JSON APIs with no anti-bot wall; about 300 lines each, plus the shared ID-variation logic |
| Simple HTML scrapers (javbus, jav321, fc2, caribbeancom, tokyohot, mgstage) | ✅ | possible | **Native, later** (Phase 5), with cheerio. Each is a small, fixture-testable parser |
| javlibrary, javdb | ⚠️ native + FlareSolverr | ✅ | **Defer.** Cloudflare is the hard part either way, and Javinizer needs FlareSolverr for it too. Once FlareSolverr runs, the native port is as easy as the sidecar, so prefer native for one stack |
| DMM direct | ✗ | ✅ | **Skip.** It is geo-blocked outside Japan, which means a Japanese proxy, usually **paid**; its SPA needs headless Chrome; it needs a content-ID cache. r18.dev serves DMM's catalogue without any of this |
| Aggregator, `.nfo`, poster crop, DMM URL rules | ✅ | ✗ | **Native.** Small pure functions, and they must use MyHomeBase's tag rules and layout |
| Organizer, templates, undo | ✗ | ✗ | **Skip.** MyHomeBase has its own layout and recycle bin (§1.4) |
| Actress DB, translation (paid LLM/DeepL APIs), r18 dump import, TUI, desktop app, web API | ✗ | ✗ | **Skip** |

**Use the sidecar as a test oracle, not a runtime dependency.** During Phases 1–2, put the Javinizer
binary on the **dev laptop** only. Run it over a list of real intake file names, and compare
`--output json` from r18dev against the native port. That gives a differential test with real data
and no production coupling. Whether a Linux ARM64 binary, or Docker at all, runs on the DS223 NAS is
**unverified**; settle that before choosing any runtime sidecar.

**Tricky areas, ranked:**
1. **Matcher fidelity.** About 25 regexes, a veto pass, folder-level part validation and a 24k-row
   table. *Mitigation:* a mechanical port with group order kept, plus every case from
   `matcher_test.go` and `catalog_accuracy_test.go` as a JSON fixture table.
2. **Changing what intake guesses today.** Swapping `guessVideoCodeFromFileName` changes the guessed
   ID for some existing intake names, and with it `siblingPartNames` and `relatedFileRank` matching.
   *Mitigation:* a characterisation test of today's guesser on real names before the swap, the
   dash-insertion rule (Q3), and a diff report.
3. **r18.dev is one community-run service.** It can change or disappear. *Mitigation:* libredmm as a
   second source, `fieldSources` showing which source answered, and a result cache so a re-file
   doesn't re-fetch.
4. **Cloudflare** (javlibrary, javdb): only with FlareSolverr, and never "solved" in our own code.
   Detect challenges and report `blocked`, the same way Javinizer does.
5. **Scraping etiquette and terms.** An honest UA, a 1 req/s gap per source, results cached, and
   requests only on explicit action or during Autopilot. No crawling.

---

## 4. Phased implementation roadmap

Each phase ends in something runnable from the CLI and covered by Vitest with no network access. The
gates are named per `CLAUDE.md`. No gate runs without asking first.

### Phase 0: decisions and fixture harvest (no app code)

- Answer the open questions in §5.
- Copy `content_id_prefixes.tsv.gz` into `src/lib/video-metadata/`, keeping the MIT notice.
- Convert the Go matcher tables (`matcher_test.go:24-562`, `catalog_accuracy_test.go`) into
  `fixtures/id-cases.json`: `{input, parentFolder?, id, part, isMultiPart}`. Expect 150 or more cases.
- Collect 30–50 **real** file names from the NAS intake folder as a second fixture set.

### Phase 1: core types and the ID parser (lib only, no network)

**Build:**
- `types.ts`, `id-patterns.ts`, `id-matcher.ts`, `id-remaster.ts`, `id-parts.ts`, `content-id.ts`,
  `content-id-prefixes.ts`.
- `matchVideoId(fileName, parentFolder?)` returns `{ id, contentIdCandidates, part, partSuffix,
  isMultiPart, matchedBy }`.
- `validatePartsInFolder(fileNames)` applies the folder-level letter and trailing confirmation.
- `toLibraryCode(id)`: the MyHomeBase dash rule (`IPX535` → `IPX-535`), pending Q3.

**Asset loading:**
- The `.tsv.gz` is read with `fs` and `gunzipSync`, once, memoised.
- Confirm that Next's server build and `scripts/publish-nas.mjs` both ship the file. If either makes
  that awkward, generate a `.ts` module from it at build time instead. It is about 400 KB raw.

**Wire-up:** none yet. `guessVideoCodeFromFileName` is untouched in this phase.

**CLI:** `video-library match-id "<file name>" [--folder <name>]`.

**Done when:** every harvested Go case passes, the real-name set produces an ID that a human agrees
with, and a characterisation diff against today's `guessVideoCodeFromFileName` has been reviewed
with Min.

**Gates:** `npx vitest run src/lib/video-metadata --pool=vmThreads`, typecheck, lib-boundary.

### Phase 1b: swap the intake guesser (one small, separate change)

- `guessVideoCodeFromFileName` → `toLibraryCode(matchVideoId(...).id)`.
- `siblingPartNames` → the ported part detection.
- Update the `library-layout.test.ts` and `folder-intake.test.ts` expectations that change, and list
  each change in the hand-off.

### Phase 2: HTTP foundation, two sources, and the merge

**Build:**
- `ports.ts` with `MetadataSource { name; search(id, signal): Promise<SourceResult> }`.
- `http.ts`: honest UA, `timeoutSignal`, JSON headers, a retry on 429/503 honouring `Retry-After`
  (capped at 60 s, three tries), mapping to the error kinds.
- `rate-limiter.ts` (a 1000 ms gap per source, with cooldown) and `challenge-detect.ts`.
- `sources/r18dev*.ts`: the content-ID candidate walk, the dvd_id lookup, `MatchMovieID` grading.
- `sources/libredmm*.ts`: including the 202 polling.
- `aggregate.ts` and `actress-merge.ts`, returning `fieldSources`.
- `scrape.ts`: a parallel fan-out over the enabled sources, a 180 s budget, a 2-failure / 60 s
  circuit breaker, then the merge.

**Fixtures:** recorded JSON responses for about 10 IDs (normal, multi-actress, remaster `H`, FC2
not-found, a 404, a 429 with `Retry-After`). The parsers are tested against those files only.

**CLI:** `video-library scrape <ID> [--sources r18dev,libredmm] [--json]`, which prints the merged
movie and its field sources.

**Done when:** the parse, merge and breaker tests pass with no network access. A manual CLI run on 10
real IDs agrees with the Javinizer oracle on title, date, maker, genres and actresses.

**Gates:** the vitest folder, typecheck, lib-boundary.

### Phase 3: `.nfo` writer, images, and the metadata-folder bridge

**Build:**
- `nfo-writer.ts`: the §1.4 schema with Kodi `set/name`.
  - Round-trip test: `parseVideoNfo(writeNfo(movie))` gives back the title, plot, genres and actors.
  - Compare against `sample_kodi.nfo`.
- `poster-crop.ts`: pure crop-box math, tested against the Go numbers (landscape, portrait, square,
  1×1, huge).
- `dmm-urls.ts`: the URL upgrades.
- An image step through `VideoImageProcessor` (sharp):
  - download the cover with the per-host Referer;
  - validate it and reject placeholders;
  - probe the poster at 600×800, else crop it.
- `writeMetadataFolder(movie, targetFolder)` writes **exactly what "Intake from a folder that contains
  meta data" already reads**: `<ID>.nfo` plus `<ID>.jpg`, plus the `-poster.jpg` / `-fanart.jpg`
  names if Q5 says so.

**Why this phase is low-risk:** the scraper's output goes through the **existing, tested intake
path**. Filing, layout, tag rules and Autopilot are all unchanged.

**CLI:** `video-library scrape <ID> --write-to <intake folder>`.

**Done when:** a scraped folder files through the existing Intake → "from a folder with meta data"
flow and lands with the right title, tags, actors and thumbnail. **This is a visual check by Min. No
gate opens a page in a browser.**

### Phase 3a: intake-folder builder (Min, 2026-12-22)

**Input:** a list of full paths to `.mp4` files named `<VIDEO ID> (<user description>).mp4`.

**Output:** one folder per video, shaped exactly like the metadata folders "Intake from a folder that
contains meta data" already reads, ready for the Intake queue or Autopilot:

```
<output root>/
  ABP-073 [Prestige]/                   folder: video ID, optional [studio]; no " - title"
    ABP-073 (hotel room).mp4            the original file, moved in
    ABP-073.nfo                         scraped data + <personal_note>
    fanart.jpg                          the scraped landscape cover (pl.jpg, upgraded)
```

**Rules:**
- **The user description goes in `<personal_note>`** in the `.nfo`, never in the folder name, title
  or plot. Example: `<personal_note>hotel room</personal_note>`, written after `<plot>`.
  - Kodi and Jellyfin ignore unknown elements, so media servers are unaffected.
  - The text is XML-escaped and cut at `VIDEO_PERSONAL_NOTE_MAX` (2000).
  - No `(…)` text in the name means no `<personal_note>` element at all.
- **The folder name has no ` - title`.** The intake reader takes a folder-name title before the
  `.nfo`'s, so leaving it out lets the scraped `<title>` become the video's title.
- **The cover is written only as `fanart.jpg`.** An `ABP-073.jpg` beside it would win as the
  thumbnail.
- **The ID comes from `guessVideoCodeFromFileName`.** That's enough for names that start with a clean
  `ABC-123`, so Phase 1's full matcher isn't needed here. FC2, the uncensored date formats and T28
  IDs are not handled.

**Reader changes** (Video Library; no migration, since `personal_note` already exists on
`vid_videos`, migration 0202):
1. `VideoNfo` gains `personalNote`, and `parseVideoNfo` reads the first `<personal_note>` outside any
   `<actor>`. `describeVideoNfo` leaves it **out** of the description lines.
2. `IntakePrefill` gains `personalNote`. `prefillFromIntakeFolder` passes it through, and the New
   Video form starts its Personal note from it.
   - A prefill template's note still fills only an empty note, so the `.nfo` note wins.
3. `AutopilotFilingFields` / `filingFieldsFromPrefill` carry `personalNote`, so the browser Autopilot
   and the server Autopilot both file it.

**New use-case:** `buildIntakeFolders(paths, outputRoot, deps)`. For each file, in order:
1. Guess the ID and take the description from the name.
2. Scrape (r18dev).
3. Create the folder, write the `.nfo` and `fanart.jpg`, then move the `.mp4` in last.
4. Report one line per file: built, or skipped with the reason.

**Behaviour to confirm before building:**
- **A failed scrape:** the file is left where it is and listed as skipped.
- **A folder that already exists:** skip that file and report it; never write over a folder.
- **Several files with the same ID:** grouped as parts of one folder, ordered by name.
- **The CLI:** `video-library make-intake-folders --list files.txt --out <root>`. A server action
  calls the same use-case.

### Phase 4: in-app integration (UI, settings, cache)

**Lib:**
- `prefillFromScrape` maps a `ScrapedMovie` straight onto `IntakePrefill`:
  - title per Q4;
  - description from the same `key = value` lines `describeVideoNfo` builds;
  - genres → tags through `applyIntakeTagRules`;
  - actresses → actors.
- An Autopilot step: when a queued item has no `.nfo`, scrape by its ID, and skip with a logged
  reason on `not_found` or `blocked`.
- Settings: which sources are on, their order, and whether Autopilot scrapes.

**Migration** (the next free number at build time, `0216_…` today, with its `.md` log):
- `vid_scrape_results(id, video_code COLLATE NOCASE, source, status, result_json, fetched_at)`.
- Unique on `(video_code, source)`.
- It caches each source's raw result so a re-file or a retry doesn't re-fetch; a refresh button
  ignores the cache.
- No change to `DEFAULT_MODULES`: this is no new module.

**Web:**
- A server action `scrapeVideoMetadataAction` with `requireModuleAccess("video-library")` on its first
  line.
- A **"Fetch metadata"** button on the New Video form. It fills only blank fields, the same rule as
  prefill templates. The `fieldSources` line shows under the form.
- A **Scrapers** card in Configuration.
- **Phone:** the button and the card restyle with `max-lg:`. No compact-only layout is needed.

**Icon slots (to confirm with the Phase 4 plan, not now):**

| Proposed id | Label | Where |
|---|---|---|
| none for the button | — | Under `CLAUDE.md`, a slot marks a *place*. A button on the New Video form is a row action, and the form itself has no slot ("the form I am filling in" is not a place, per `video-library-sections.ts`) |
| `video_library_section_scrapers` | Scrapers | **Only if** the source settings become their own Manage section rather than a card in Configuration. The id is derived from the section slug. Recommendation: **a card in Configuration, so no new slot** |

**Done when:** "Fetch metadata" fills a form on desktop and phone, Autopilot scrapes a folder with no
`.nfo`, and a second fetch of the same ID is served from the cache.

**Gates:** typecheck, lint (TSX changed), lib-boundary, the video-library and video-metadata tests,
and the migration dry-run (`migrations/` changed). Run the full `npm run verify` once, at the end.

### Phase 5 (optional): more sources

Take these in order of value against cost:
1. javbus, jav321, fc2, caribbeancom, tokyohot. Each needs `cheerio`, plus `TextDecoder` for EUC-JP.
2. javstash, with a user API key stored in settings.
3. javlibrary and javdb behind a **self-hosted FlareSolverr** container.
   - That needs Docker somewhere on the LAN, which is unverified for the DS223.
   - Add the cookie session store, and detect challenges as `blocked`.
4. Proxies through the `undici` package's `ProxyAgent` and `fetch-socks`, only if a source needs one.

Every addition is one `sources/<name>.ts` and `<name>-parse.ts` pair, plus recorded HTML fixtures.

**Rough size:**
- Phase 1 is the largest, about 1,500 lines of TS plus fixtures.
- Phase 2 is about 900 lines.
- Phase 3 is about 400 lines.
- Phase 4 is about 600 lines plus one migration.
- Each Phase 5 source is about 150–300 lines.

---

## 5. Open questions (answers change the work)

1. **Where should scraping enter?**
   - (a) A CLI that writes metadata folders for the existing intake (Phase 3 alone).
   - (b) A "Fetch metadata" button on the form.
   - (c) Inside the server Autopilot.
   - Or all three.
   - Is the Javinizer step that produces today's metadata folders something to *replace*, or to keep
     alongside?
2. **Is there Docker on the NAS, or another LAN box?** This decides whether FlareSolverr, and with it
   javlibrary and javdb, is reachable at all, and whether a runtime sidecar is even possible.
3. **ID shape:** Javinizer keeps `IPX535` as it is, while today's guesser writes `IPX-535`, and the
   prefix folders depend on the dash. Recommendation: keep MyHomeBase's dash insertion as a final
   step (`toLibraryCode`). Agree?
4. **Which title?** r18dev gives an English `title` and a Japanese `original_title`.
   - Which one fills the Video's title?
   - Should the other go into the description as `Original title = …`?
   - Should maker, label, series, director and release date become description lines, tags, or (for
     the release date) **a new column**? A new column is a schema change and a migration.
5. **Thumbnail and files written:**
   - Should the video's thumbnail be the **landscape cover** (`pl.jpg`) or the **cropped 2:3
     poster**?
   - Should filing also write `-poster.jpg` / `-fanart.jpg` and an `.nfo` beside the video, so
     Jellyfin/Kodi on the NAS sees them? Today it moves an `.nfo` only if one came with the video.
6. **Screenshots:** keep the two ffmpeg sample frames Autopilot grabs today, or also download DMM's
   screenshots (`<cid>jp-N.jpg`) up to the 3-screenshot cap?
7. **Actor names:** "First Last" romaji (Javinizer's `.nfo` default), or Japanese names? Existing
   Performers profiles are keyed by name, so this choice should stay fixed once made.

---

## 6. Explicitly out of scope

- DMM direct scraping.
- Headless Chrome.
- Paid proxies.
- Machine translation (OpenAI, DeepL and Google are all paid).
- The r18.dev SQL dump import.
- Actress alias database and catalog-name sync.
- Javinizer's organizer, templates, staging, undo and collision review.
- Its web API, TUI and desktop app.
- Any Javinizer element for a personal note. `<personal_note>` is MyHomeBase's own (Phase 3a);
  Javinizer has nothing like it.
- Trailer downloads.
- Per-part `.nfo` files.
- The `.nfo` merge strategies.
