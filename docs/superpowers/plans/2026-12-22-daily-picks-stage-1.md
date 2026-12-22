# Daily Picks (Stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working FreeTube fork whose home page offers a fixed daily set of quality-first picks with wildcards, in a new dark and light design.

**Architecture:** All choosing logic is pure functions in `src/renderer/helpers/picks/`, tested without Electron or a network. A Vuex module fetches and caches channel data through FreeTube's existing local API, runs the chooser once a day, and saves the result in a new NeDB datastore. New pages read from that module; FreeTube's playback code is untouched.

**Tech Stack:** Electron 45, Vue 3.5, Vuex 4, NeDB, youtubei.js 18, pnpm. Tests use Node 22's built-in runner (`node --test`), so no test dependency is added.

**Spec:** Claude Doc "Daily picks video app: design", https://claude.ai/artifact/9RJW4vaZH3qvKQTn4XHgbN

**Covers:** spec build stage 1, plus "Look and feel". Later plans cover stage 2 (blocking topics in search and suggestions, "New find" channels, channels featured by trusted ones), stage 3 (local model) and stage 4 (sharing lists, installers).

## Global Constraints

- Base: FreeTube 0.26.1, commit `e750f8d`. Keep upstream edits small; new logic goes in new files.
- Licence stays AGPL-3.0-or-later. Keep FreeTube's copyright notices and credit it on the About page.
- Working name in code: `daily-picks`. It must not use FreeTube's name, logo or user-data folder.
- Never used to choose picks: trending status, comment counts, watch time, YouTube recommendations.
- Popularity: 20% of the score by default, 0% to 40% by slider, applied only after the quality minimum.
- Defaults: 5 picks a day, one wildcard in five, new picks at 4 am local time. A limit of `0` means unlimited.
- The daily number limits picks only. Search and subscriptions keep working.
- Full details are fetched for at most 30 videos a day. Channel requests run one at a time, 1.5 seconds apart.
- All user data stays on the computer.
- Typeface: Libron (OFL-1.1, from `@fontsource/libron`), bundled with the app, for headings and text.
- Every new visible string goes in `static/locales/en-US.yaml`.

## Review Focus

1. **Not enough good videos** (narrow interests, short list): show fewer picks and say so; never lower the quality minimum. Pinned in Task 4.
2. **Offline or blocked on first launch:** a clear message and Retry, not a blank page. If saved picks exist, show them. Pinned in Task 6.
3. **Clock or time-zone change, or app left open past 4 am:** one set per day key; picks change on next visit to the page, never under the reader. Pinned in Tasks 2 and 6.
4. **Changing the daily number mid-day:** raising it adds picks at the end; lowering it hides from the end; existing picks keep their order. Pinned in Task 6.
5. **A pick deleted or made private after being chosen:** replaced once from the reserve list. Pinned in Task 6.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/renderer/helpers/picks/topics.js` | Topic map and distance between topics |
| `src/renderer/helpers/picks/day.js` | Day key and seeded ordering |
| `src/renderer/helpers/picks/slots.js` | Sharing slots between interests and wildcards |
| `src/renderer/helpers/picks/score.js` | Clickbait, quality, popularity, final score |
| `src/renderer/helpers/picks/choose.js` | Turning candidates into a day's picks |
| `src/renderer/helpers/picks/candidates.js` | Fetching and caching channel videos and details |
| `src/renderer/store/modules/picks.js` | State, persistence, feedback |
| `static/trusted-channels.json` | The hand-picked list |
| `src/renderer/views/Picks/`, `src/renderer/views/PicksSetup/` | New pages |
| `src/renderer/picks-theme.css` | Dark and light design tokens |
| `tests/picks/*.test.js` | Tests for all of the above logic |

---

### Task 1: Fork identity and test runner

**Files:**
- Modify: `package.json`, `src/main/index.js`, `src/renderer/App.vue`, `src/renderer/views/About/`
- Create: `_icons/` replacements (plain placeholder mark), `tests/picks/identity.test.js`

**Interfaces:**
- Produces: `pnpm test` running `node --test "tests/**/*.test.js"`

- [ ] **Step 1: Write the failing test** `identity.test.js`: `package.json` has `name === 'daily-picks'`, `productName === 'Daily Picks'`, `license === 'AGPL-3.0-or-later'`.
- [ ] **Step 2:** Add the `test` script. Run `pnpm install && pnpm test`. Expected: FAIL on `name`.
- [ ] **Step 3:** Change the names and app ID. Turn off FreeTube's update check (`checkForNewUpdates` area in `App.vue`, around line 261), the `autoUpdater` call in `src/main/index.js` (line 2358) and any blog check, since they would point users at FreeTube's releases. Add "Based on FreeTube" with a link and licence text to About.
- [ ] **Step 4:** Run `pnpm test && pnpm run lint && pnpm run dev`. Expected: PASS; the app opens, and its data folder is `daily-picks`, not `FreeTube`.
- [ ] **Step 5:** Commit `"set up fork identity and tests"`.

### Task 2: Topic map and day key

**Files:** Create `topics.js`, `day.js`; Test `topics.test.js`, `day.test.js`

**Interfaces:**
- Produces:
  - `TOPICS: { id: string, area: string, near: string[] }[]`
  - `topicDistance(a: string, b: string): 0 | 1 | 2 | 3`
  - `chooseWildcardTopics({ count, interests: string[], recent: string[], blocked: string[], resting: string[], lastUsed: Record<string, string>, available: string[] }): string[]`
  - `dayKey(date: Date): string` as `YYYY-MM-DD`
  - `seededOrder(dayKey: string, id: string): number`

- [ ] **Step 1: Write the failing tests**

```js
test('map is sound', () => {
  assert.ok(TOPICS.length >= 55 && TOPICS.length <= 65)
  for (const t of TOPICS) for (const n of t.near) assert.ok(TOPICS.some(x => x.id === n && x.near.includes(t.id)))
})
test('distance', () => {
  assert.equal(topicDistance('history', 'history'), 0)
  assert.equal(topicDistance('history', 'archaeology'), 1)
  assert.equal(topicDistance('geology', 'puppetry'), 3)
})
test('wildcards avoid interests, blocked and resting topics', () => {
  const got = chooseWildcardTopics({ count: 3, interests: ['history'], recent: [], blocked: ['puppetry'],
    resting: ['geology'], lastUsed: {}, available: ['history', 'archaeology', 'puppetry', 'geology', 'dance', 'botany', 'maths'] })
  assert.deepEqual([...got].sort(), ['botany', 'dance', 'maths'])
})
test('least recently used topic goes first', () => { /* lastUsed dance 2026-12-01, botany 2026-12-20, count 1 -> ['dance'] */ })
test('day turns at 4 am local time', () => {
  assert.equal(dayKey(new Date(2026, 11, 23, 3, 59)), '2026-12-22')
  assert.equal(dayKey(new Date(2026, 11, 23, 4, 0)), '2026-12-23')
})
test('order is stable within a day', () => assert.equal(seededOrder('2026-12-22', 'abc'), seededOrder('2026-12-22', 'abc')))
```

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** Areas: science, nature, arts, craft, history, society, technology, mind, places. Distance: same 0, listed as near 1, same area 2, otherwise 3. Wildcards use distance 3 from every interest and recent topic; fall back to 2 only if too few remain; never 0 or 1. `dayKey` subtracts four hours using local date fields.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `"add topic map and day key"`.

### Task 3: Slots and scoring

**Files:** Create `slots.js`, `score.js`; Test `slots.test.js`, `score.test.js`

**Interfaces:**
- Produces:
  - `allocateSlots({ limit, interests: { topic, weight: 1 | 2 }[], wildcardShare, credits: Record<string, number> }): { topics: string[], wildcards: number, credits }`
  - `Video = { videoId, title, description, authorId, author, lengthSeconds, viewCount: number | null, likeCount: number | null, published: number | null, hasSources, hasChapters, hasHumanCaptions: boolean | null, sponsorShare: number | null }`
  - `Channel = { id, name, topics: string[], reason: string, beginnerFriendly: boolean, medianViews: number | null }`
  - `clickbaitScore(title: string): number` from 0 to 1
  - `qualityScore({ video, channel, topic: string | null, feedback: number }): number`, where `feedback` is 0 to 1 and 0.5 is neutral
  - `popularityScore(video, channel): number`
  - `finalScore(quality, popularity, weight): number | null`

- [ ] **Step 1: Write the failing tests**

```js
test('6 slots: lots, some, some', () => {
  const r = allocateSlots({ limit: 6, wildcardShare: 0.2, credits: {},
    interests: [{ topic: 'science', weight: 2 }, { topic: 'art', weight: 1 }, { topic: 'history', weight: 1 }] })
  assert.equal(r.wildcards, 1)
  assert.equal(r.topics.length, 5)
  assert.ok(r.topics.filter(t => t === 'science').length >= 2)
})
test('missed interests catch up', () => { /* 6 equal interests, limit 3, share 0, two days: every topic appears once */ })
test('wildcard counts', () => { /* limit 2 -> 0, 3 -> 1, 5 -> 1, 10 -> 2, share 0 -> always 0 */ })
test('clickbait', () => {
  assert.ok(clickbaitScore("You WON'T BELIEVE what happened next!!!") >= 0.5)
  assert.ok(clickbaitScore('How NASA and the BBC archived the Moon landings') < 0.2)
})
test('views cannot rescue a poor video', () => assert.equal(finalScore(0.44, 1, 0.4), null))
test('popularity weight is capped at 40%', () => assert.equal(finalScore(0.5, 1, 0.9), finalScore(0.5, 1, 0.4)))
test('small channel standout beats large channel average', () => {
  assert.ok(popularityScore({ viewCount: 40000, likeCount: null }, { medianViews: 5000 }) >
            popularityScore({ viewCount: 2e6, likeCount: null }, { medianViews: 2e6 }))
})
test('missing numbers are neutral', () => assert.equal(popularityScore({ viewCount: null, likeCount: null }, { medianViews: null }), 0.5))
test('videos under 7 days old are neutral', () => { /* published 2 days ago, any views -> 0.5 */ })
```

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Slots: each day add `slots × weight / total weight` to every interest's credit, then repeatedly give a slot to the highest credit and subtract 1. Wildcards are `round(limit × share)`, with at least 1 when the limit is 3 or more and share is above 0.
  - Quality: vouching 0.40, topic match 0.25, feedback 0.20, signs of care 0.15 (mean of known signs; none known is 0.5), minus 0.3 × clickbait. For wildcards (`topic: null`) drop topic match and divide by 0.75.
  - Topic match: 1 when the channel has only that topic, otherwise 0.5, plus 0.5 if the topic's keywords appear in the title or description.
  - Popularity: mean of `clamp((log2(views / medianViews) + 2) / 4)` and `clamp(likes / views / 0.05)`, using whichever exist.
  - Final: `null` below quality 0.45, otherwise `(1 − w) × quality + w × popularity`, with `w` clamped to 0 to 0.4.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `"add slot sharing and scoring"`.

### Task 4: The chooser

**Files:** Create `choose.js`; Test `choose.test.js`

**Interfaces:**
- Consumes: everything produced by Tasks 2 and 3
- Produces:
  - `Pick = { video: Video, channelId, topic, isWildcard, reasons: ('trusted' | 'liked-similar' | 'outside-interests' | 'cites-sources' | 'channel-standout')[] }`
  - `choosePicks({ dayKey, candidates: { video, channel }[], slots, wildcardTopics, blocked, excludedVideoIds: Set, subscribedIds: Set, hiddenChannelIds: Set, feedbackFor: (channelId, topic) => number, popularityWeight }): { picks: Pick[], reserves: Pick[], short: boolean }`

- [ ] **Step 1: Write the failing tests**, one each, built from a small `makeCandidate()` helper:
  - `same input gives identical picks`
  - `one video per channel`
  - `removes subscribed channels, hidden channels, excluded videos, Shorts (60 s or less), live and upcoming videos`
  - `removes titles with clickbait 0.5 or more`
  - `blocked topic never appears, including as a wildcard`
  - `with 4 or more picks, includes one channel with median views under 50,000 and one at or above it, when both have passing videos`
  - `no more than half the picks are over 40 minutes when shorter ones pass`
  - `too few passing videos: returns fewer picks and short === true`
  - `wildcards meet a quality of 0.55, not 0.45, and prefer beginnerFriendly on a tie`
  - `wildcard picks sit between other picks, never first`
- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove, score, fill each slot with the best remaining video for its topic, then fix the size and length mix by swapping the lowest-scoring pick within the same topic. Break ties with `seededOrder`. An unfilled topic slot passes to the interest with the next-highest credit. Keep up to 10 reserves.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `"add daily chooser"`.

### Task 5: Trusted channel list

**Files:** Create `static/trusted-channels.json`, `_scripts/checkTrustedChannels.mjs`; Test `trusted.test.js`

**Interfaces:**
- Produces: a JSON array of `Channel` without `medianViews`; `pnpm run check-channels`

- [ ] **Step 1: Write the failing test:** every `id` matches `/^UC[\w-]{22}$/` and is unique; every topic exists in `TOPICS`; `reason` is 20 to 160 characters; every topic has at least 2 channels; at least a third of entries are flagged by the curator as lesser-known (`"small": true`).
- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL, file not found.
- [ ] **Step 3:** Draft about 200 channels in a review sheet: name, link, topics, reason. **Stop for the owner's approval.** Only approved rows go into the JSON.
- [ ] **Step 4:** Write `check-channels`, which opens each channel through youtubei.js and reports any whose ID is missing, whose name differs, or that has not uploaded for two years. IDs are taken from this check, never from memory. It needs a connection that can reach YouTube.
- [ ] **Step 5:** Run `pnpm test && pnpm run check-channels`. Expected: PASS; 0 missing, 0 mismatched.
- [ ] **Step 6:** Commit `"add approved trusted channels"`.

### Task 6: Fetching, saving and feedback

**Files:**
- Create: `candidates.js`, `src/renderer/store/modules/picks.js`
- Modify: `src/datastores/index.js`, `src/datastores/handlers/{base,electron,web,index}.js`, `src/constants.js`, `src/main/index.js`, `src/preload/interface.js`, `src/renderer/store/modules/{index,settings}.js`, `src/renderer/App.vue`
- Test: `candidates.test.js`, `picks-store.test.js`

**Interfaces:**
- Consumes: `getLocalChannelVideos(id)`, `getLocalVideoInfo(id)`, `choosePicks`, `allocateSlots`, `chooseWildcardTopics`
- Produces:
  - Settings: `picksDailyLimit: 5`, `picksInterests: '[]'`, `picksBlockedTopics: '[]'`, `picksWildcardShare: 0.2`, `picksPopularityWeight: 0.2`, `picksSetupDone: false`
  - Datastore `picks` and `DBPicksHandlers` with `find`, `upsert`, `delete`, `deleteAll`, copying the search-history handlers
  - `refreshChannels({ channels, cache, fetchChannel, wait, now }): Promise<{ cache, failed: string[] }>`
  - Actions `loadToday()`, `loadMore()`, `retry()`, `sendFeedback({ pick, kind: 'more' | 'less' | 'never-channel' | 'worth-it' | 'not-worth-it' })`
  - Getters `getTodaysPicks: Pick[]`, `getPicksStatus: 'setup' | 'loading' | 'ready' | 'short' | 'stale' | 'error'`

- [ ] **Step 1: Write the failing tests** with fake fetchers and an in-memory store. Keep the logic in plain functions so Vuex is not needed.
  - `channel cache lasts 3 days; one request at a time, 1500 ms apart`
  - `details fetched for no more than 30 videos a day, counting retries`
  - `one failing channel does not stop the rest`
  - `second loadToday on the same day returns the saved picks with no requests`
  - `day change while the page is open does not swap picks until the page is revisited`
  - `offline with saved picks gives 'stale'; offline with none gives 'error'`
  - `raising the limit appends; lowering then raising it restores the same picks`
  - `unavailable pick is replaced from reserves once`
  - `offered videos are not offered again`
  - `"less" on an interest lowers that channel's feedback; on a wildcard it rests the topic for 60 days`
  - `"never-channel" excludes the channel and replaces the pick`
  - `unlimited loads 10 at a time and ends in 'short' when none pass`
- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Each refresh covers a rotating set of up to 40 channels: those serving today's topics first, then the stalest. The first launch shows picks as soon as the day's topics are covered. Mirror the search-history IPC, including `isFreeTubeUrl` checks and window syncing.
- [ ] **Step 4:** Run `pnpm test && pnpm run lint`. Expected: PASS.
- [ ] **Step 5:** Commit `"fetch, save and learn from picks"`.

### Task 7: Agree the look

**Files:** Create a mock-up only; no app code.

- [ ] **Step 1:** Make two directions for Today's Picks, setup and the watch page, each in dark and light, at 1280 px and 800 px wide.
- [ ] **Step 2:** **Stop for the owner to choose.** Record the chosen colours, typefaces, spacing and corner sizes in the spec under "Look and feel".

### Task 8: Theme and app frame

**Files:**
- Create: `src/renderer/picks-theme.css`, `tests/picks/theme.test.js`
- Modify: `src/renderer/main.js`, `SideNav.vue`, `TopNav.vue`, `FtButton`, `FtIconButton`, `ft-card`, `FtToggleSwitch`, `ThemeSettings.vue`, `src/renderer/router/index.js`

**Interfaces:**
- Produces: the token names already used by `themes.css` with new values for `.system`, `.light` and `.dark`, plus `--space-1` to `--space-6`, `--radius`, `--font-display`, `--font-body`

- [ ] **Step 1: Write the failing test:** read `picks-theme.css`, and for light and dark check that `--primary-text-color` and `--secondary-text-color` each reach 4.5:1 against `--bg-color` and `--card-bg-color`, and that both modes define the same tokens.
- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL.
- [ ] **Step 3: Implement** using Task 7's choices, loading the file after `themes.css`. Appearance offers System, Light and Dark first; FreeTube's other themes move under Advanced. The sidebar holds Today, Subscriptions, Library and Search. Library contains playlists, history and channels. Remove the Trending and Popular routes and links. Wrap transitions in `prefers-reduced-motion: no-preference`. Bundle fonts locally.
- [ ] **Step 4:** Run `pnpm test && pnpm run lint`. Then open Subscriptions, Search, Watch, Channel and Settings in both modes. Expected: PASS; no unreadable text, no leftover FreeTube branding.
- [ ] **Step 5:** Commit `"add new theme and app frame"`.

### Task 9: Setup and Today's Picks pages

**Files:**
- Create: `src/renderer/views/PicksSetup/PicksSetup.vue`, `src/renderer/views/Picks/Picks.vue`, `src/renderer/components/PickCard/PickCard.vue`, `src/renderer/components/PicksSettings/PicksSettings.vue`
- Modify: `router/index.js`, `Settings.vue`, `src/renderer/store/modules/settings.js` (`landingPage: 'today'`), `views/Watch/`, `static/locales/en-US.yaml`

**Interfaces:**
- Consumes: Task 6 settings, actions and getters
- Produces: routes `/today` and `/setup`

- [ ] **Step 1:** Build setup in three steps: interests (off, some, lots), topics to block, and daily number (1 to 20, or unlimited). A topic cannot be both chosen and blocked. At least one interest is needed to continue.
- [ ] **Step 2:** Build Today's Picks: date and count, one `PickCard` per pick, and a closing line, "That's today's picks. More at 4 am." Unlimited shows "Load more" instead.
- [ ] **Step 3:** Build `PickCard`: image, title, channel, length, topic or "Wildcard", reason sentence, three feedback buttons. Show no view, like or subscriber counts. "More like this" on a wildcard also offers "Add to my interests".
- [ ] **Step 4:** Give each status its own wording:
  - `short`: "Only 3 videos were good enough today."
  - `stale`: "Couldn't refresh. Showing your last picks."
  - `error`: "Couldn't reach YouTube." with Retry
- [ ] **Step 5:** Add picks settings: daily number, interests, blocked topics, wildcard share, the "Hidden gems" to "Well known" slider, and a list of trusted channels with their reasons and a remove button.
- [ ] **Step 6:** After a pick has been watched past 80%, show one dismissible "Worth your time?" with Yes and No.
- [ ] **Step 7:** Check by hand with a fresh data folder: setup to picks, every status, keyboard only, both modes, 800 px wide, restart keeps the same picks. Run `pnpm test && pnpm run lint`. Expected: PASS.
- [ ] **Step 8:** Commit `"add setup and today's picks"`.

### Task 10: Full trial

- [ ] **Step 1:** Run `pnpm run build` on a computer that can reach YouTube, and install the result.
- [ ] **Step 2:** Use it with three different sets of interests, moving the day on seven times each. Record: picks offered, repeats (expected 0), blocked topics shown (expected 0), wildcards per day (expected 1), and requests per day (expected no more than 30 details and 40 channels).
- [ ] **Step 3:** The owner marks each pick good or poor. Under 70% good means changing the list or weights before stage 2 starts.
- [ ] **Step 4:** Commit fixes, then tag `stage-1`.
