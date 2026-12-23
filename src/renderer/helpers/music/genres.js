/**
 * The genres with people who recommend small artists in them.
 * `column` is a monthly column on Bandcamp Daily, written by a named person.
 * `page` lists everything it writes about a genre, including reviews of single albums.
 * @type {{ id: string, column?: string, page?: string }[]}
 */
export const GENRES = [
  { id: 'ambient', column: 'best-ambient', page: 'ambient' },
  { id: 'beats', column: 'best-beat-tapes' },
  { id: 'classical', column: 'best-contemporary-classical', page: 'classical' },
  { id: 'club', column: 'best-club-music' },
  { id: 'country', column: 'best-country', page: 'country' },
  { id: 'electronic', column: 'best-electronic', page: 'electronic' },
  { id: 'experimental', column: 'best-experimental', page: 'experimental' },
  { id: 'field-recordings', column: 'best-field-recordings' },
  { id: 'folk', column: 'best-folk', page: 'folk' },
  { id: 'hip-hop', column: 'best-hip-hop', page: 'hip-hop-rap' },
  { id: 'indie', page: 'alternative' },
  { id: 'jazz', column: 'best-jazz', page: 'jazz' },
  { id: 'latin', column: 'best-latin', page: 'latin' },
  { id: 'metal', column: 'best-metal', page: 'metal' },
  { id: 'punk', column: 'best-punk', page: 'punk' },
  { id: 'soul', column: 'best-soul', page: 'r-b-soul' }
]

/**
 * Channels where people choose and film or share other people's music. Big names on them are filtered out like anywhere else.
 * @type {{ name: string, url: string | null, genres: string[] }[]}
 */
export const CURATORS = [
  { name: 'GemsOnVHS', url: 'https://www.youtube.com/gemsonvhs', genres: ['folk', 'country'] },
  { name: 'Western AF', url: null, genres: ['country', 'folk'] },
  { name: 'Audiotree', url: null, genres: ['indie', 'punk'] },
  { name: 'KEXP', url: null, genres: ['indie'] },
  { name: 'La Blogothèque', url: null, genres: ['indie'] },
  { name: 'Black Metal Promotion', url: null, genres: ['metal'] },
  { name: 'Electronic Love Collective', url: null, genres: ['club', 'electronic'] }
]

/** @param {string} id */
export const getGenre = (id) => GENRES.find(genre => genre.id === id)
