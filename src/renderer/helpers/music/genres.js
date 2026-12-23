/**
 * The genres with people who recommend small artists in them.
 * `column` is a monthly column on Bandcamp Daily, written by a named person.
 * @type {{ id: string, column?: string }[]}
 */
export const GENRES = [
  { id: 'ambient', column: 'best-ambient' },
  { id: 'beats', column: 'best-beat-tapes' },
  { id: 'classical', column: 'best-contemporary-classical' },
  { id: 'club', column: 'best-club-music' },
  { id: 'country', column: 'best-country' },
  { id: 'electronic', column: 'best-electronic' },
  { id: 'experimental', column: 'best-experimental' },
  { id: 'field-recordings', column: 'best-field-recordings' },
  { id: 'folk', column: 'best-folk' },
  { id: 'hip-hop', column: 'best-hip-hop' },
  { id: 'indie' },
  { id: 'jazz', column: 'best-jazz' },
  { id: 'latin', column: 'best-latin' },
  { id: 'metal', column: 'best-metal' },
  { id: 'punk', column: 'best-punk' },
  { id: 'soul', column: 'best-soul' }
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
