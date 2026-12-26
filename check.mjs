import { chromium } from 'playwright'
import { preview } from 'vite'
const local = process.env.LOCAL ? await preview() : null
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: process.env.ATLAS_IP
    ? ['--host-resolver-rules=MAP atlas.shiner.app ' + process.env.ATLAS_IP]
    : [],
})
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 } })
  page.setDefaultTimeout(5500)
  page.on('pageerror', (err) => console.log('ERR', err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url().slice(0, 90))
  })
  await page.goto(
    local ? 'http://localhost:4173' : 'https://atlas.shiner.app/',
    { waitUntil: 'domcontentloaded' },
  )
  await page.waitForTimeout(2400)
  await page.screenshot({ path: '../../work/atlas.jpg', quality: 75 })
  await page.setViewportSize({ width: 412, height: 915 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  await page.screenshot({ path: '../../work/mobile.jpg' })
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).first().click()
  await click('Add to library')
  await click('Disappointing')
  await click('Something positive stands out')
  await page.getByText('I own this').click()
  await page
    .getByPlaceholder('Blu-ray, Apple TV, Prime Video')
    .fill('Blu-ray, Apple TV')
  await click('Add section')
  await page.getByPlaceholder('Write a note…').fill('test')
  await page.locator('dialog .primary').last().click()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await click('Library')
  console.log(
    await page.locator('.card').first().innerText(),
    await page.evaluate(() => JSON.parse(localStorage.atlas).items[0].sections),
  )
  await click('Sign in')
  await page.waitForTimeout(1500)
  console.log(
    'Google frames',
    page.frames().map((x) => x.url().slice(0, 50)),
  )
} finally {
  await browser.close()
  await local?.close()
}
