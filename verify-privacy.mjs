import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import worker from './worker.mjs'

const browser = await chromium.launch({ channel: 'msedge' })
try {
  const page = await browser.newPage()
  const origin = 'https://atlas.invalid'
  const requests = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    requests.push(url.href)
    if (url.origin !== origin || url.pathname.startsWith('/api/'))
      return route.abort()
    const response = await worker.fetch(new Request(url), {})
    return route.fulfill({
      headers: {
        'Content-Security-Policy': response.headers.get(
          'Content-Security-Policy',
        ),
      },
      contentType: response.headers.get('content-type'),
      body: gunzipSync(await response.arrayBuffer()),
    })
  })
  for (const width of [1280, 412, 320]) {
    await page.setViewportSize({ width, height: 900 })
    requests.length = 0
    const url = origin + (width === 412 ? '/privacy' : '/privacy/')
    await page.goto(url)
    assert.equal(await page.locator('h1').innerText(), 'Privacy policy')
    assert.equal(await page.locator('section').count(), 6)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    )
    assert.deepEqual(requests, [url])
    if (width === 412)
      await page.screenshot({ path: '../../work/privacy-mobile.png' })
    await page.getByRole('link', { name: 'Privacy requests' }).click()
    assert.equal(new URL(page.url()).hash, '#contact')
  }
  await page.goto(origin)
  await page.getByRole('button', { name: 'Sign in' }).click()
  assert.equal(await page.locator('dialog a').getAttribute('href'), '/privacy/')
  await page.keyboard.press('Escape')
  await page.locator('footer a').click()
  assert.equal(await page.title(), 'Privacy policy · Atlas')
  console.log('Privacy routes, layout, links and network isolation passed')
  let attempts = 0
  const user = {
    handle: 'sample',
    items: [],
    feeds: [],
    public: false,
    connections: [],
  }
  await page.route(origin + '/api/me', (route) =>
    route.fulfill({ json: { user: attempts === 2 ? null : user } }),
  )
  await page.route(origin + '/api/account/delete', (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      confirmation: '@sample',
    })
    attempts++
    return attempts === 1
      ? route.fulfill({ status: 502, json: { error: 'Test failure' } })
      : route.fulfill({ json: { deleted: true } })
  })
  await page.setViewportSize({ width: 412, height: 915 })
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  await page.evaluate(() =>
    localStorage.setItem(
      'atlas',
      JSON.stringify({ items: [], feeds: ['https://example.org/rss'] }),
    ),
  )
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('@sample').click()
  await button('Delete account').click()
  const input = page.getByLabel('Type @sample to confirm')
  const remove = button('Permanently delete account')
  await input.fill('@someone')
  assert.equal(await remove.isDisabled(), true)
  await button('Cancel').click()
  assert.equal(attempts, 0)
  await button('Delete account').click()
  assert.equal(await input.inputValue(), '')
  await input.fill('@sample')
  await remove.click()
  await page.getByRole('alert').waitFor()
  await remove.click()
  await page
    .locator('.toast:visible')
    .filter({ hasText: 'Account deleted.' })
    .waitFor()
  assert.equal(attempts, 2)
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.atlas).feeds.length),
    1,
  )
  console.log(
    'Account confirmation, cancellation, retry and guest preservation passed',
  )
} finally {
  await browser.close()
}
