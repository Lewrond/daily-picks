// Finds the YouTube id of every channel in _scripts/data/channels.json and writes static/trusted-channels.json.
// Needs a connection that can reach YouTube. It can be stopped and started again: ids already found are kept.
import { readFile, writeFile } from 'node:fs/promises'
import { Innertube } from 'youtubei.js'

const SOURCES = new URL('data/channels.json', import.meta.url)
const RESULT = new URL('../static/trusted-channels.json', import.meta.url)
const GAP = 1500

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))
const simplify = (name) => name.toLowerCase().normalize('NFKD').replaceAll(/\(.*?\)|[^\p{L}\p{N}]/gu, '')

const sources = JSON.parse(await readFile(SOURCES, 'utf8'))
const found = new Map(JSON.parse(await readFile(RESULT, 'utf8')).filter(({ id }) => id).map(channel => [channel.name, channel]))
const youtube = await Innertube.create({ retrieve_player: false })
const problems = []

async function findId({ name, url }) {
  if (url) {
    const endpoint = await youtube.resolveURL(url)
    return endpoint.payload.browseId
  }

  // Only an exact name counts, so that a copycat or a fan channel is never picked by mistake
  const results = await youtube.search(name, { type: 'channel' })
  const matches = results.channels.filter(channel => simplify(channel.author.name) === simplify(name))
  return matches[0]?.id
}

async function save() {
  const channels = sources.map(source => found.get(source.name) ?? { id: null, ...source, beginnerFriendly: false })
  await writeFile(RESULT, JSON.stringify(channels, null, 1) + '\n')
}

for (const [index, source] of sources.entries()) {
  if (found.has(source.name)) { continue }

  try {
    const id = await findId(source)
    if (!/^UC[\w-]{22}$/.test(id ?? '')) {
      problems.push(`${source.name}: not found`)
    } else if ([...found.values()].some(channel => channel.id === id)) {
      problems.push(`${source.name}: same channel as another entry`)
    } else {
      const { name, url, topics, reason, tier } = source
      found.set(name, { id, name, url, topics, reason, tier, beginnerFriendly: false })
      await save()
    }
  } catch (error) {
    problems.push(`${source.name}: ${error.message}`)
  }

  console.log(`${index + 1}/${sources.length} ${source.name}`)
  await wait(GAP)
}

await save()
console.log(`\n${found.size} of ${sources.length} channels ready.`)
if (problems.length > 0) { console.log(`\nCheck these by hand:\n${problems.join('\n')}`) }
