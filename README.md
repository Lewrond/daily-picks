# Daily Picks

A browser extension that offers a few good videos a day instead of an endless feed. No adverts, no comments, no algorithm built to keep you scrolling.

Daily Picks is a fork of [FreeTube](https://github.com/FreeTubeApp/FreeTube), which does the hard work of talking to YouTube privately. It is not made or endorsed by the FreeTube team, so please don't report problems with it to them.

## What it does

- **Today**: a small number of videos you choose (or unlimited), spread over your interests. They come from a list of about 1,000 channels recommended by people, not from what gets the most clicks. About one in five is a wildcard from outside your interests, and at least a third come from smaller creators when there are good ones. Nothing is offered twice.
- **Rediscover**: a few older videos a day from channels you already follow.
- **Music**: small artists only, each recommended by a named writer in [Bandcamp Daily](https://daily.bandcamp.com/) or by people who film and share independent musicians. You choose the genres.
- **Pinned videos**, a **calendar** of earlier days, and a check that finds subscriptions that don't match your interests.

Everything you choose is stored in your browser. Your YouTube login is never used.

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
| `src/renderer/helpers/picks` | How videos are chosen |
| `src/renderer/helpers/music` | How music is found |
| `_scripts/data/channels.json` | The channels, with why each one is there |
| `tests` | Run them with `pnpm test` |

The FreeTube desktop app is still in here and still builds with `pnpm run build`, but Music needs the extension.

## Licence

[GNU AGPLv3](LICENSE), the same as FreeTube. Most of this code was written by the [FreeTube contributors](https://github.com/FreeTubeApp/FreeTube/graphs/contributors). The Libron font is under the SIL Open Font Licence.

Daily Picks is not connected with YouTube, Google or Bandcamp.
