import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { APP_NAME } from './app'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

it('uses one name everywhere', () => {
  const html = read('index.html')
  expect(html).toContain(`<title>${APP_NAME}</title>`)
  expect(html).toContain(`name="apple-mobile-web-app-title" content="${APP_NAME}"`)
  const manifest = JSON.parse(read('public/manifest.webmanifest'))
  expect([manifest.name, manifest.short_name]).toEqual([APP_NAME, APP_NAME])
})
