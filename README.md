# Daily Picks

A browser extension that offers a few good videos a day instead of an endless feed. No adverts, no comments, no algorithm built to keep you scrolling.

Daily Picks is a fork of [FreeTube](https://github.com/FreeTubeApp/FreeTube), which does the hard work of talking to YouTube privately. It is not made or endorsed by the FreeTube team, so please don't report problems with it to them.

## What it does differently from FreeTube

**In your browser**

- Runs as an extension in Chrome, Edge or Brave. FreeTube is a desktop app.
- Ordinary YouTube tabs are left alone, and your YouTube login is never used.

**Today: a few good videos a day**

- You set the number, or choose unlimited. The picks stay the same all day and change at 4 am.
- You say what you want more of from more than 60 topics, and block the ones you never want to see.
- Picks are spread over your interests, with wildcards from topics far outside them.
- Videos come from about 1,000 channels that people recommended, not from what gets the most clicks.
- Quality comes first. A slider sets how much popularity counts, from hidden gems to well known.
- At least a third come from creators with under 100,000 subscribers, when there are good ones.
- Clickbait titles, Shorts, live streams and age-restricted videos are left out.
- Nothing is offered twice, even when it was uploaded again under another address.
- Each pick says why it was chosen, and learns from "More like this", "Not for me" and "Never this channel".

**New channels every week**

- Once a week it reads Open Culture, Kottke, Hackaday, Laughing Squid, Aeon and Hacker News, and adds suitable channels they mention.
- A notice lists each new channel and links to where it was recommended. You can remove any of them.

**Music: small artists, recommended by people**

- Only artists with under 25,000 subscribers, found through [Bandcamp Daily](https://daily.bandcamp.com/) and channels that film or share independent musicians. Each one says who recommended it.
- You choose which genres you want some, lots or none of, and can leave out full albums and live recordings.
- Checked for new recommendations once a week. No artist is offered twice.

**Rediscover: older videos from channels you follow**

- A few a day, picked at random, leaving out ones that did really poorly for their channel.
- "I've already watched this" and "Don't suggest" bring another in their place.

**Also new**

- Pin a video you're part way through to the top of Today.
- A calendar of the picks from earlier days.
- After you import subscriptions, a check for channels that don't match your interests. You choose what to remove.
- A "Play next" button when a video ends, instead of a column of suggestions.
- A new design in light and dark, set in the Libron typeface.

**Taken out**

- Comments, Up Next, Trending and Popular.

Everything you choose is stored in your browser.

## Install it in Chrome, Edge or Brave

You need [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm run pack:extension
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `dist/extension` folder.

To update, build again and click the reload arrow on that page. Removing the extension deletes your picks and settings.

If something doesn't play, right-click the extension's icon and choose **Options** to run a check of each step.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/extension` | What makes it work as a browser extension |
| `src/renderer/helpers/picks` | How videos are chosen. The sites read each week are in `sources.js` |
| `src/renderer/helpers/music` | How music is found |
| `_scripts/data/channels.json` | The channels, with why each one is there |
| `tests` | Run them with `pnpm test` |

The FreeTube desktop app is still in here and still builds with `pnpm run build`, but Music and the weekly check for new channels need the extension.

## Licence

[GNU AGPLv3](LICENSE), the same as FreeTube. Most of this code was written by the [FreeTube contributors](https://github.com/FreeTubeApp/FreeTube/graphs/contributors). The Libron font is under the SIL Open Font Licence.

Daily Picks is not connected with YouTube, Google, Bandcamp or the sites it reads.
