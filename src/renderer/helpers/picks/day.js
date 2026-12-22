const NEW_DAY_HOUR = 4

/**
 * The day a set of picks belongs to, as YYYY-MM-DD. A new day starts at 4 am local time.
 * @param {Date} date
 */
export function dayKey(date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getHours() < NEW_DAY_HOUR ? 1 : 0))
  const pad = (number) => String(number).padStart(2, '0')

  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}

/**
 * A number from 0 to 1 that looks random but is always the same for one day and id (FNV-1a hash).
 * @param {string} day
 * @param {string} id
 */
export function seededOrder(day, id) {
  let hash = 0x811c9dc5

  for (const character of `${day}:${id}`) {
    hash = Math.imul(hash ^ character.codePointAt(0), 0x01000193)
  }

  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d)
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32
}

/**
 * The days of a month as calendar weeks. Days outside the month are null.
 * @param {number} year
 * @param {number} month 0 is January
 * @param {number} firstWeekday 0 is Sunday
 * @returns {(string | null)[][]}
 */
export function monthWeeks(year, month, firstWeekday) {
  const length = new Date(year, month + 1, 0).getDate()
  const cells = Array(((new Date(year, month, 1).getDay() - firstWeekday) + 7) % 7).fill(null)
  // Noon, so that the 4 am rule never moves a day
  for (let day = 1; day <= length; day++) { cells.push(dayKey(new Date(year, month, day, 12))) }
  while (cells.length % 7 !== 0) { cells.push(null) }

  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7))
}
