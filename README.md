# Daily Picks

**A set number of quality videos a day, only from channels that people recommend.** Daily Picks is a browser extension for Chrome, Edge and Brave, and a fork of [FreeTube](https://github.com/FreeTubeApp/FreeTube). No adverts, no comments, no endless feed.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/today-dark.png">
  <img src="docs/screenshots/today-light.png" alt="The Today page, titled Wednesday's picks. It lists five videos, each with a large picture and a line saying why it was chosen.">
</picture>

[A set number a day](#a-set-number-of-quality-videos-a-day) · [Recommended by people](#only-from-human-recommended-channels) · [Topics](#choose-or-block-topics) · [Wildcards](#wildcard-choices) · [Music](#music-recommendations) · [Rediscover](#rediscover-older-videos-from-your-subscriptions) · [Pins](#pin-videos-to-the-home-page) · [What's gone](#no-comments-up-next-or-shorts) · [Install](#install-it-in-chrome-edge-or-brave)

<sub>The channels, artists and videos in these screenshots are made up.</sub>

## A set number of quality videos a day

You decide how many videos you get, from one to as many as you like. They're chosen once a day and stay the same until 4 am, so there's nothing new to check for and nothing to scroll.

<img src="docs/screenshots/settings.png" width="720" alt="Settings: how many videos a day, a slider from hidden gems to well known, and a slider for wildcards.">

- **Quality comes first.** Popularity plays a smaller part, and a slider sets how much, from hidden gems to well known.
- **Small creators get a place.** At least a third of the picks come from channels with under 100,000 subscribers, when there are good ones.
- **Clickbait is left out**, and so are live streams and age-restricted videos.
- **Nothing is offered twice**, even if it was uploaded again under another address.
- **Every pick says why it's there.** "More like this", "Not for me" and "Never this channel" shape the next ones.

Missed a day? A calendar brings back the picks from earlier days.

<img src="docs/screenshots/calendar.png" width="560" alt="A calendar of the month under the heading Wednesday's picks.">

## Only from human-recommended channels

Picks come from a list of about 1,000 channels that people recommended, each with a note on why it's there. What gets the most clicks doesn't decide what's on it.

The list also grows. Once a week, Daily Picks reads [Open Culture](https://www.openculture.com/), [Kottke](https://kottke.org/), [Hackaday](https://hackaday.com/), [Laughing Squid](https://laughingsquid.com/), [Aeon](https://aeon.co/) and [Hacker News](https://news.ycombinator.com/), and adds suitable channels they mention. A notice shows what was added and links to who recommended it. You can remove any of them.

<img src="docs/screenshots/new-channels.png" width="640" alt="A notice saying that six new channels were added. Each shows its topics, a link to the site that recommended it and a Remove button.">

## Choose or block topics

Pick from more than 60 topics, from physics to puppetry, and say whether you want some or lots of each. Your picks are spread across them. Block a topic, such as gaming, reaction videos or celebrity news, and it never appears in your picks.

<img src="docs/screenshots/topics.png" width="720" alt="The page What would you like more of, with Off, Some and Lots for each topic, and a row of topics to never show.">

Bringing your subscriptions with you? After you import them, Daily Picks can point out channels that don't seem to match your topics. You choose which to remove.

## Wildcard choices

About one pick in five is a wildcard: a good video from a topic far outside your interests, the kind you'd never be shown because you never clicked on anything like it. A slider sets how many you get, or none at all.

<img src="docs/screenshots/wildcard.png" width="720" alt="A pick marked Wildcard: something you didn't ask for. It says it is a long way from your interests.">

## Music recommendations

Off the beaten track music, only from small artists and only when a person recommended it. Recommendations come from the writers at [Bandcamp Daily](https://daily.bandcamp.com/) and from channels that film or share independent musicians. Each one says who recommended it.

<img src="docs/screenshots/music.png" width="720" alt="The Music page, with songs by small artists. Each links to the article that recommended it.">

- **Small means small:** under 25,000 subscribers.
- **You choose the genres:** never, some or lots of each. You can also leave out full albums and live recordings.
- **One in five is a surprise** from a genre you didn't ask for. Genres set to "Never" stay out.
- **Checked every week** for new recommendations, and no artist is offered twice.

<img src="docs/screenshots/music-genres.png" width="720" alt="Choosing music genres, with Never, Off, Some and Lots for each.">

## Rediscover older videos from your subscriptions

A few older videos a day from the channels you follow, picked at random. Ones that did really poorly for their channel are left out. They stay the same all day, and you choose how many you get.

<img src="docs/screenshots/rediscover.png" width="720" alt="The Rediscover page, with five older videos from subscribed channels.">

Seen one already, or not interested? "I've already watched this" and "Don't suggest" bring another in its place.

## Pin videos to the home page

Partway through something long? Pin it, and it waits at the top of Today, with a bar showing how far you got.

<img src="docs/screenshots/pinned.png" width="720" alt="A pinned video above the day's picks, with a bar showing it is just over half watched.">

## No comments, Up Next or Shorts

The page you watch on has the video and what its maker wrote about it. That's all.

<img src="docs/screenshots/watch.png" width="720" alt="The watch page: a large video with its title and channel below, and no column of suggestions.">

- **Comments and Up Next are gone.** So are the Trending and Popular pages.
- **Shorts are never picked.** Their tabs on channel pages and in Subscriptions are hidden, unless you turn them back on in Settings.
- **The next pick waits for you.** When a video ends, a button offers it, and nothing starts until you press it.

<img src="docs/screenshots/play-next.png" width="720" alt="At the end of a video, a card names the next pick and has a Play next button.">

## Private, as FreeTube is

You don't need an account. Your YouTube login is never used, ordinary YouTube tabs are left alone, and everything you choose stays in your browser. Light and dark follow your computer's setting.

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
