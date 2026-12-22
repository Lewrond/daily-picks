import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const css = readFileSync(new URL('../../src/renderer/picks-theme.css', import.meta.url), 'utf8')

function tokens(mode) {
  const block = css.match(new RegExp(`\\.${mode} \\{([^}]+)\\}`))[1]
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]))
}

function luminance(hex) {
  const full = hex.length === 4 ? hex.replaceAll(/[^#]/g, '$&$&') : hex
  const [r, g, b] = full.match(/\w\w/g).map(pair => parseInt(pair, 16) / 255)
    .map(value => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

test('light and dark define the same tokens', () => {
  assert.deepEqual(Object.keys(tokens('light')).sort(), Object.keys(tokens('dark')).sort())
})

for (const mode of ['light', 'dark']) {
  test(`${mode} text is readable on every surface`, () => {
    const t = tokens(mode)
    for (const text of ['--primary-text-color', '--secondary-text-color', '--tertiary-text-color', '--picks-accent']) {
      for (const surface of ['--bg-color', '--card-bg-color', '--side-nav-color']) {
        const ratio = contrast(t[text], t[surface])
        assert.ok(ratio >= 4.5, `${text} on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    assert.ok(contrast(t['--picks-on-accent'], t['--picks-accent']) >= 4.5)
  })
}
