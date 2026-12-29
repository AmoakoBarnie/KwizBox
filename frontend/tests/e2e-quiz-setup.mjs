// Run against a local preview. All learner data and API responses are synthetic.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const base = new URL(process.argv[2] || 'http://127.0.0.1:5174')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox'],
})

async function setup(query, test) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const account = Promise.withResolvers()
  const catalogue = { Science: { B5: { Light: [] }, B6: { Light: [] } }, English: { B6: { Reading: [] } } }
  await page.route('**/*', async route => {
    const { origin, pathname, searchParams } = new URL(route.request().url())
    if (origin !== base.origin) return route.abort()
    if (pathname === '/auth/me') {
      await account.promise
      return route.fulfill({ json: { id: 7, nickname: 'Example', class_level: 'B6' } })
    }
    if (pathname === '/curriculum/topics') {
      return route.fulfill({ json: searchParams.has('availability')
        ? { topics: catalogue, activities: { reading: 6 }, sizes: { Science: { total: 9 }, English: { total: 16 } } }
        : catalogue })
    }
    if (/^\/(auth|curriculum|quiz)\//.test(pathname)) {
      errors.push(pathname)
      return route.abort()
    }
    return route.continue()
  })
  try {
    await page.goto(new URL('/choose-quiz' + query, base).href, { waitUntil: 'domcontentloaded' })
    const grade = page.getByRole('button', { name: /^Your class/ })
    await expect(grade).toBeVisible()
    await test(page, grade, account.resolve)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    assert.deepEqual(errors, [])
  } finally {
    account.resolve()
    await page.close()
  }
}

try {
  await setup('?subject=English&reading_passages=true', async (page, grade, release) => {
    await expect(grade).toContainText('Choose')
    release()
    await expect(grade).toContainText('BS6')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('.reading-toggle input')).toBeChecked()
    await expect(page.locator('.start-btn')).toHaveAccessibleDescription('up to 6 questions')
    await page.reload()
    await expect(grade).toContainText('BS6')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
  console.log('PASS direct visits and reloads recover the saved class and explicit activity')

  await setup('?daily=true', async (page, grade, release) => {
    await grade.click()
    await page.getByRole('button', { name: 'BS5' }).click()
    const loaded = page.waitForResponse(response => response.url() === new URL('/auth/me', base).href)
    release()
    await loaded
    await page.getByRole('button', { name: /^Subject/ }).click()
    const science = page.getByRole('button', { name: 'Science', exact: true })
    await expect(science.locator('.subject-stamp svg')).toHaveCount(1)
    await science.click()
    await expect(grade).toContainText('BS5')
    await expect(page.locator('.start-btn')).toHaveAccessibleDescription('up to 9 questions')
  })
  console.log('PASS a manual class selection wins over a late account response')

  await setup('?class_level=B5&offline=true&subject=Science', async (page, grade, release) => {
    const pending = Promise.withResolvers()
    let requested
    await page.route('**/quiz/offline-pack', async route => {
      requested = route.request().postDataJSON()
      await pending.promise
      await route.fulfill({ json: [{ id: 101, question: 'Test', options: ['A', 'B'], answer_index: 0 }] })
    })
    release()
    const size = page.getByRole('combobox', { name: 'Questions per pack' })
    await size.selectOption('36')
    await page.getByRole('checkbox', { name: /Low-data mode/ }).check()
    await expect(size).toHaveValue('12')
    await expect(size).toBeDisabled()
    await expect(grade).toContainText('BS5')
    await page.getByRole('button', { name: 'Save for offline' }).click()
    const progress = page.getByRole('progressbar')
    try {
      await expect(progress).toHaveAccessibleName(/Downloading questions/)
      assert.equal(await progress.getAttribute('aria-valuenow'), null)
      await expect(progress.locator('.offline-progress-fill')).toHaveCSS('animation-name', 'none')
    } finally {
      pending.resolve()
    }
    await expect(page.getByRole('button', { name: 'Practice offline' })).toBeEnabled()
    await expect(progress).toHaveCount(0)
    assert.equal(requested.class_level, 'B5')
    assert.equal(requested.count, 12)
    assert.equal(requested.text_only, true)
  })
  console.log('PASS linked class, compact pack size, indeterminate transfer and verified save')
} finally {
  await browser.close()
}
