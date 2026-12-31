import { test, expect } from '@playwright/test'
import { start, email, password } from './harness.js'
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH } })
test('create an office, upload and share a home, respond on mobile, verify office sync', async ({
  browser,
  page,
}) => {
  test.setTimeout(90000)
  const app = await start(4399)
  const errors = []
  const attach = (p) => p.on('pageerror', (err) => errors.push(err.message))
  attach(page)
  const login = async (email) => {
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').fill(password)
    await page.locator('button[type=submit]').click()
  }
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click({ timeout: 5000 })
  try {
    await page.goto(app.base + '/admin')
    await login(email)
    await click('Media storage')
    await expect(page.getByText('Office limits')).toBeVisible()
    await page.getByRole('button', { name: 'Test connection' }).first().click()
    await expect(page.getByText('Write, read and delete verified.')).toBeVisible()
    await click('Offices')
    await click('Register New Office')
    const owner = 'sales@example.test'
    for (const [placeholder, value] of [
      ['Office Name', 'Palm Realty'],
      ['City', 'Indore'],
      ['Owner Full', 'Test Owner'],
      ['WhatsApp Phone', '9999999999'],
      ['Dealer Login Email', owner],
      ['Dealer Login Password', password],
    ])
      await page.getByPlaceholder(placeholder).fill(value)
    await click('Register Office & Create Login')
    await expect(page.getByText('Office Login Ready!')).toBeVisible()
    await click('Done')
    await page.locator('button.office-row').first().click()
    await expect(page.getByText('Pause Office Access')).toBeVisible()
    await click('Sign Out')
    await expect(page.locator('input[type=email]')).toBeVisible()
    await page.goto(app.base)
    await click('Office login')
    await login(owner)
    await click('Properties')
    await click('Add Property')
    await page.getByPlaceholder('e.g. AB Road').fill('The Palm Villa')
    await page.getByPlaceholder('AB Road', { exact: true }).fill('Nipania')
    await page.getByLabel('Length (ft)').fill('40')
    await page.getByLabel('Breadth (ft)').fill('30.5')
    await click('Use rounded area')
    await click('Photos')
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles(['public/villa.webp', 'public/example-0.webp'])
    await click('Set cover')
    await click('Save Property')
    await expect(page.getByText('The Palm Villa', { exact: true }).first()).toBeVisible()
    await click('Clients')
    await click('Add Client')
    await page.getByPlaceholder('e.g. Rohan Sharma').fill('Test Buyer')
    await page.getByPlaceholder('+91 98260 00000').fill('9898989898')
    await click('Add Client & Create Link')
    await expect(page.getByText('Share Link Ready!')).toBeVisible()
    const data = await (await page.request.get(app.base + '/api/bootstrap')).json()
    await page.reload()
    await expect(page.getByText('Test Buyer', { exact: true }).first()).toBeVisible()
    const mobile = await browser.newPage({ viewport: { width: 360, height: 780 } })
    attach(mobile)
    await mobile.goto(app.base)
    for (const width of [320, 375, 768, 1024]) {
      await mobile.setViewportSize({ width, height: 780 })
      const box = await mobile.getByRole('button', { name: 'Office login' }).boundingBox()
      expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
    await mobile.setViewportSize({ width: 360, height: 780 })
    await mobile.getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(mobile.locator('.reach a').first()).toHaveAttribute(
      'href',
      'mailto:buildwithagentx@gmail.com',
    )
    await expect(mobile.locator('.reach a').nth(1)).toHaveAttribute(
      'href',
      'https://www.instagram.com/build_with_agentx/',
    )
    await mobile.goto(app.base + '/?share=' + data.clients[0].shareToken)
    await expect(mobile.getByText('40 ft × 30.5 ft')).toBeVisible()
    await expect(mobile.getByText('The Palm Villa', { exact: true })).toBeVisible()
    await expect
      .poll(() =>
        mobile
          .locator('img')
          .first()
          .evaluate((img) => img.naturalWidth),
      )
      .toBeGreaterThan(0)
    await mobile.getByRole('button', { name: 'Like', exact: true }).click({ timeout: 4000 })
    if (data.agencies[0].modules.calendar) await mobile.getByText('Confirm Visit').click({ timeout: 4000 })
    await expect(mobile.getByText(/Visit booked · Visit/)).toBeVisible()
    await expect(page.getByText(/1\s*Liked/i).first()).toBeVisible()
    await mobile.getByRole('button', { name: 'Next photo' }).click()
    await mobile.getByRole('button', { name: 'Open gallery' }).click()
    await expect(mobile.getByRole('dialog', { name: 'Gallery' })).toBeVisible()
    await mobile.keyboard.press('Escape')
    await mobile.reload()
    await expect(mobile.getByText('Liked', { exact: true }).last()).toBeVisible()
    await mobile.getByRole('button', { name: 'Not Interested' }).click()
    await mobile.getByText('Send Feedback').click()
    await expect(mobile.getByText('Feedback sent')).toBeVisible()
    await mobile.close()
    await click('Open Test Buyer')
    await expect(page.getByText('Shared properties')).toBeVisible()
    await click('All clients')
    await click('Site Visits')
    await expect(page.getByText('cancelled', { exact: true }).last()).toBeVisible()
    await click('WhatsApp')
    await page.locator('.compose textarea').fill('Checking in about your shortlist')
    await click('Log reminder')
    await page.locator('.history summary').first().click()
    await expect(page.getByText('Checking in about your shortlist', { exact: true }).last()).toBeVisible()
    await page.setViewportSize({ width: 360, height: 780 })
    await click('Open navigation')
    await click('Share listings')
    await click('Select')
    await expect(page.getByText('1 selected')).toBeVisible()
    await click('Open navigation')
    await click('Follow-ups')
    await expect(page.getByText('Test Buyer', { exact: true })).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('admin edits an office and confirms its permanent deletion', async ({ page }) => {
  const app = await start(4405)
  try {
    await page.goto(app.base+'/admin')
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').fill(password)
    await page.locator('button[type=submit]').click()
    await page.getByRole('button',{name:'Register New Office'}).click()
    for (const [placeholder, value] of [
      ['Office Name','Remove Me'], ['City','Delhi'], ['Owner Full','Example Owner'],
      ['WhatsApp Phone','9999999999'], ['Dealer Login Email','remove@example.test'], ['Dealer Login Password',password],
    ]) await page.getByPlaceholder(placeholder).fill(value)
    await page.getByRole('button',{name:'Register Office & Create Login'}).click()
    await page.getByRole('button',{name:'Done',exact:true}).click()
    await page.locator('button.office-row').first().click()
    await page.getByRole('button',{name:'Edit Office',exact:true}).click()
    await expect(page.getByRole('dialog',{name:'Edit office'})).toBeVisible()
    await page.getByPlaceholder('Office Name').fill('Updated Office')
    await page.getByPlaceholder('City').fill('Noida')
    await page.getByRole('button',{name:'Save Changes',exact:true}).click()
    await expect(page.getByText('Updated Office',{exact:true})).toBeVisible()
    page.once('dialog',d=>d.dismiss())
    await page.getByRole('button',{name:'Delete Office',exact:true}).click()
    await expect(page.getByText('Updated Office',{exact:true})).toBeVisible()
    page.once('dialog',d=>d.accept('Updated Office'))
    await page.getByRole('button',{name:'Delete Office',exact:true}).click()
    await expect(page.getByText('Register your first office to issue its login.')).toBeVisible()
  } finally { await app.close() }
})
