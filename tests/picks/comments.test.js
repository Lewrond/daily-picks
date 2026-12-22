import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const url = (path) => new URL(`../../${path}`, import.meta.url)

test('comments are never loaded or offered', () => {
  assert.ok(!existsSync(url('src/renderer/components/CommentSection')))
  assert.ok(!existsSync(url('src/renderer/components/FtComment')))
  for (const path of [
    'src/renderer/views/Watch/Watch.vue',
    'src/renderer/views/Watch/Watch.js',
    'src/renderer/views/Post.vue',
    'src/renderer/components/FtCommunityPost/FtCommunityPost.vue',
    'src/renderer/components/DistractionSettings/DistractionSettings.vue',
    'src/renderer/store/modules/settings.js',
    'src/renderer/helpers/api/local.js',
    'src/renderer/helpers/api/invidious.js'
  ]) {
    assert.doesNotMatch(readFileSync(url(path), 'utf8'), /CommentSection|hideComment|HideComment|getLocalComments|GetComment/, path)
  }
})
