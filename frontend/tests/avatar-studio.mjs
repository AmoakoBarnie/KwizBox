import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Uses the isolated, reduced-motion, non-WebGL fixture in e2e-gameplay-ui.
export async function checkStudio({ context, page, server, errors }, base) {
  const writes = []
  await context.route('**/auth/me/avatar', route => {
    const patch = route.request().postDataJSON()
    writes.push(patch)
    if (writes.length === 1) return route.fulfill({ status: 503, json: { detail: 'Retry' } })
    server.user.avatar = patch
    return route.fulfill({ json: server.user })
  })
  const studio = page.locator('.dress')
  const button = name => studio.getByRole('button', { name, exact: typeof name === 'string' })
  const model = studio.locator('.mascot-3d')
  const scene = studio.locator('.outfit-stage .campus-view')
  const pixels = () => model.locator('canvas').evaluate(canvas => canvas.toDataURL())
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto(base + '/profile#avatar')
  await expect(model.locator('canvas[data-renderer=software]')).toBeVisible({ timeout: 15000 })
  await button('Scene').click()
  await button('City').click()
  await button('Undo').click()
  await expect(scene).toHaveAttribute('data-scene', 'classic')
  await button('Uniform').click()
  await button('Try a look').click()
  await button('Heritage').click()
  await button('Scene').click()
  await button('Reef').click()
  await expect(scene).toHaveAttribute('data-scene', 'ocean')
  await button('Pose').click()
  const idle = await pixels()
  for (const name of ['Walk', 'Nod', 'Jump']) {
    await button(name).click()
    await expect(model).toHaveAttribute('data-anim', name.toLowerCase())
    await expect.poll(async () => (await pixels()) !== idle).toBe(true)
  }
  await expect(button('Pause animation')).toHaveCount(0)
  await button('My looks').click()
  await button(/^Save on this device/).click()
  await expect(button(/^Saved on this device/)).toBeDisabled()
  await button('Reset').click()
  await expect(model).toHaveAttribute('data-outfit', 'classic')
  await expect(scene).toHaveAttribute('data-scene', 'classic')
  await button('Undo').click()
  await expect(model).toHaveAttribute('data-outfit', 'heritage')
  await expect(scene).toHaveAttribute('data-scene', 'ocean')
  await button('Cancel').click()
  await expect(scene).toHaveAttribute('data-scene', 'classic')
  await page.reload()
  await button('My looks').click()
  await studio.locator('.dress-entry button:first-child').click()
  await expect(model).toHaveAttribute('data-outfit', 'heritage')
  await expect(scene).toHaveAttribute('data-scene', 'ocean')
  assert.deepEqual(writes, [])
  await button('Save look').click()
  await expect(studio.locator('.dress-save')).toHaveText('Couldn’t save')
  await expect(model).toHaveAttribute('data-outfit', 'heritage')
  await button('Save look').click()
  await expect(studio.locator('.dress-save')).toHaveText('Auto-saved')
  const expected = { gender: 'male', skin: 'warm', hair: 'original', hat: 'none', accessory: 'none', outfit: 'heritage' }
  assert.deepEqual(writes, [expected, expected])
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    for (const name of ['Scene', 'Pose', 'My looks']) {
      await button(name).click()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' at ' + width)
    }
  }
  await button('Remove Heritage look 1').click()
  await button('Confirm removal of Heritage look 1').click()
  await expect(studio.locator('.dress-entry')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await button('Pose').click()
  await button('Pause animation').click()
  await button('Play animation').click()
  // A local entry cannot grant shop ownership even if injected from another tab.
  await page.evaluate(look => {
    localStorage.setItem('kwizbox_looks_v1:42', JSON.stringify([{ look, scene: 'sunset' }]))
  }, { ...expected, outfit: 'ocean', owned: true })
  await button('My looks').click()
  await studio.locator('.dress-entry button:first-child').click()
  await expect(button('Save look')).toBeDisabled()
  await button('Cancel').click()
  await expect(model).toHaveAttribute('data-outfit', 'heritage')
  assert.equal(writes.length, 2)
  assert.deepEqual(errors, [])
}
