# PortWatch VI – TRMNL plugin

Shows how close the community is to running GTA VI on PC, on a [TRMNL](https://trmnl.com) e-ink display. It reproduces the "Overall progress · Community-tested in PortWatch Lab" panel of [PortWatch VI](https://portwatch-vi.xyz): the leader's score, four key figures, the top 6 builds on the progress bar and the six milestones. The scores come from the site's PortWatch Lab, where testers report how each build runs.

[![Show on TRMNL](docs/show-on-trmnl.svg)](https://trmnl.com/recipes/portwatch-vi-551061)

![Full screen](docs/preview-full.png)

This is an unofficial plugin. PortWatch VI is made by [4lwayz](https://github.com/4lwayz/portwatch-vi); this repo only reads its public data and copies the rules that decide which builds count, so the numbers match the site.

## How it works

```text
portwatch-vi.xyz/data/community.json (Lab scores, rewritten about every 15 minutes by the site)
portwatch-vi.xyz/data/tracker.json   (~200 KB; only its list of builds taken off GitHub is used)
portwatch-vi.xyz/data/pinned.json    (the owner's pinned message)
  → GitHub workflow, about every 15 minutes (.github/workflows/build-data.yml)
      1. scripts/build-data.mjs  ranks the builds that count and writes data/trmnl.json (~2 KB)
      2. scripts/check-drift.mjs compares the result with the site's own lab-engine.js and scoring.js
      3. commits data/trmnl.json, only if it changed (each Lab scoring run)
  → TRMNL polls data/trmnl.json and renders src/*.liquid
```

TRMNL does not poll the site's files directly because private plugins whose polled response is over about 100 KB get degraded.

GitHub does not guarantee scheduled runs on time: under load it delays or skips them, so "every 15 minutes" is best effort (gaps of a few hours happen). If the data looks stale, run the workflow by hand (see below).

Both scripts download the site's files through `scripts/fetch.mjs`, which retries transient failures (connection errors, timeouts, 429 and 5xx responses) up to four times with a growing wait, so a brief outage of the site does not fail a run. A run still fails when the site stays unreachable or answers with an error that retrying cannot fix.

If step 1 or 2 fails, nothing is committed, and the display keeps showing the last good data. When a run fails, a separate `report` job (the only one with `issues: write` and `actions: read`, the latter to fetch the failing run's log) opens an issue labelled `workflow-failure` naming the failing step and quoting an excerpt of its error log, or adds a comment to the one already open; when a run succeeds again it comments and closes it. GitHub also emails the owner. An `AssertionError` in the excerpt means the site changed which builds it counts or its milestones, and `scripts/build-data.mjs` needs the same change; a fetch error means the site stayed unreachable past the retries in `scripts/fetch.mjs`.

`check-drift.mjs` runs code downloaded from portwatch-vi.xyz, so the workflow gives it no push access: only the commit step receives the token.

## Install on TRMNL

### (recommended) Install the recipe from TRMNL

Click the "Show on TRMNL" button at the top of this page, or open the [recipe page](https://trmnl.com/recipes/portwatch-vi-551061), and install it from there.

### Import it manually

TRMNL imports a private plugin from a zip holding `settings.yml` and the `.liquid` files, with no folders inside ([TRMNL's import guide](https://help.trmnl.com/en/articles/10542599-importing-and-exporting-private-plugins)). `src/` is laid out that way.

1. Build the zip from a copy of this repo (macOS and Linux):

   ```bash
   cd src && zip -j ../portwatch-vi-trmnl.zip settings.yml *.liquid && cd ..
   ```

   Don't use macOS Finder's **Compress "src"** or GitHub's **Download ZIP**: they put the files inside a folder, and TRMNL then answers "The ZIP file does not contain settings.yml".

2. In TRMNL, open the **Private Plugin** settings page, click **Import new** and choose `portwatch-vi-trmnl.zip`. TRMNL creates the plugin and adds it to your playlist.
3. Optional: in the plugin's settings, upload `src/icon.svg` as its icon (a slanted "VI", black and white). The zip import does not carry an icon.

The zip sets everything: polling `https://raw.githubusercontent.com/nlhomme/trmnl-gtavi-portwatch/main/data/trmnl.json` with GET, a refresh every 60 minutes, no transform (the data is already in its final shape), and the markup for the Shared tab and the four sizes.

To set it up by hand instead, create a Private Plugin with the values of `src/settings.yml`, then paste `shared.liquid` into the **Shared** tab and each other `.liquid` file into the tab of the same size.

## Screen sizes

| Size | Shows |
|---|---|
| Full | Everything: score, leader, 4 figures, top 6 markers, bar, 6 milestones; also the owner's pinned message (2 lines on the OG, 3 on the X) |
| Half horizontal | Score, leader, top-3 average, testers, next milestone, bar, the milestones' percentages (too short for their names); on the TRMNL X only, also the pinned message (2 lines) |
| Half vertical | Score, leader, 4 figures, bar, next milestone (too narrow for markers and milestone labels); also the pinned message (2 lines on the OG, 3 on the X) |
| Quadrant | Score, leader, top-3 average, testers, bar, next milestone |

The pinned message is shown on the Full and Half vertical views of both screens, and on the Half horizontal view of the TRMNL X only (on the OG it is 240 px tall and the milestones would be pushed under the title bar). The Quadrant is too small. It is cut to plain text of at most 200 characters (no formatting, links shortened to their host, cut at a word with "…") and clamped to 2 lines on the OG (3 on the X; 2 on the X's Half horizontal), one more in portrait on the X, so a long message cannot push the bar off the screen. It disappears when the site hides it. The images in `docs/` show the OG with today's message; the X layout was previewed on TRMNL (test plugin) only.

Every size shows, in its title bar, when PortWatch VI last refreshed its data ("Updated 24 Nov, 14:29", in the device owner's time zone).

The layouts adapt to the TRMNL X (bigger text, markers and bar) and to portrait screens: in portrait the big score sits above the other figures instead of beside them, and on the OG in portrait the milestone names under the bar are hidden (only their percentages stay), as six names do not fit its width.

The Lab puts five milestones in the first 30% of the bar, closer together than a name is wide, so on the Full screen every other milestone name sits one line lower (Half horizontal is too short for names and shows only the percentages). The big score is sized for five characters ("91.5%").

| Half horizontal | Half vertical | Quadrant |
|---|---|---|
| ![](docs/preview-half-horizontal.png) | ![](docs/preview-half-vertical.png) | ![](docs/preview-quadrant.png) |

The previews were rendered locally in Chrome with TRMNL's CSS, not on a device, from the data of 1 Dec 2026.

## Data: `data/trmnl.json`

Generated by `scripts/build-data.mjs`; never edit it by hand.

| Field | Meaning | Example |
|---|---|---|
| `updated` | When the site's Lab scoring run last wrote its data (ISO, UTC); shown in the title bar as "Updated 24 Nov, 14:29" in the device owner's time zone | `"2026-11-24T13:29:54.857Z"` |
| `score` | Leader's Lab score, 0–100 | `79` |
| `leader` | Leader's name | `"VIctory-xmem"` |
| `leader_reached_label` | Last milestone the leader reached | `"Playable"` |
| `furthest_label` | Furthest milestone any ranked build reached | `"Playable"` |
| `top3` | Average score of the top 3 | `67.5` |
| `testers` | Testers who have reported to the Lab | `1684` |
| `builds` | Builds ranked on the bar (open builds with a mode that counts) | `7` |
| `milestones[]` | The 6 milestones the Lab shows, from "Exe runs" at 6% to "Complete" at 100%: `label`, `at` (% on the bar), `left` (start of its 14%-wide label box), `state` (`reached`, `next` or `todo`) | |
| `pinned` | The owner's pinned message, or `null` when the site shows none: `name`, `text` (plain text, at most 200 characters), `updated` (ISO, UTC) | `{"name":"4lwayz","text":"ReVIctory and Mandy …","updated":"2026-12-01T15:00:45Z"}` |
| `markers[]` | Top 6 builds on the bar: `name`, `initials`, `score`, `x` (true position), `a` (drawn position, spread so markers don't overlap, at most 90 so the leader's label stays on screen), `left` (start of its 12%-wide box), `leader` (`true` for the leader) | |

## Run the scripts by hand

Needs Node.js 22 or later, no packages.

```bash
node scripts/build-data.mjs    # writes data/trmnl.json from the live site
node scripts/check-drift.mjs   # compares data/trmnl.json with the site's code
```

`build-data.mjs` was tested locally. `check-drift.mjs` was also run locally and passed.

To run the workflow without waiting for the hour: **Actions → Build TRMNL data → Run workflow**.
