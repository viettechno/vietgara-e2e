// E2E-DOC-020 · In the web console, the owner designs and publishes a payment voucher template for the K80 roll
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/11_Documents.md
//
// The owner opens the voucher's K80 template from the garage settings,
// changes its blocks while the server's preview follows, publishes it, then
// brings back the built-in template. That a print then uses the published
// version, and a reprint the version of its first print, is in the blackbox
// suite (E2E-DOC-017 and 018).
import { expect, test } from '../../src/fixtures/index.js'

test('E2E-DOC-020 the owner designs and publishes a payment voucher template for the K80 roll', async ({ page, signIn, freshOwner }) => {
  const owner = await freshOwner('doc020')
  const gid = (await owner.api.createGarage({ name: 'QA Gara DOC020' })).id ?? ''
  await signIn(owner.session, gid)

  // Step 1: the eight templates, all built-in; the voucher's K80 opens the editor.
  await page.goto(`/garages/${gid}/settings`)
  await expect(page.getByText('Built-in', { exact: true })).toHaveCount(8)
  await page.getByRole('link', { name: 'Design the template of Payment voucher on K80 roll (80 mm)' }).click()
  await expect(page.getByRole('heading', { name: 'Payment voucher · K80 roll (80 mm)' })).toBeVisible()
  const blocks = page.getByRole('list', { name: 'Blocks' })
  await expect(blocks.getByRole('listitem')).toHaveCount(7)
  const preview = page.getByRole('img', { name: 'Preview of the template with sample data' })
  await expect(preview).toBeVisible()

  // Step 2: the divider under the title goes, a closing text comes; the preview is drawn again.
  const redrawn = page.waitForResponse((r) => r.url().includes('print-templates:preview') && r.ok())
  await page.getByRole('button', { name: 'Remove 3. Line' }).click()
  await page.getByLabel('Block to add').selectOption('PRINT_BLOCK_TYPE_TEXT')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Text', { exact: true }).fill('Hẹn gặp lại!')
  await page.getByLabel('Alignment').last().selectOption('center')
  expect((await redrawn).headers()['content-type']).toContain('image/png')

  // Step 3: saved, then published.
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft, not published')).toBeVisible()
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Version 1 · in use')).toBeVisible()

  // Step 4: the built-in template again; the version and the draft are kept.
  await page.getByRole('button', { name: 'Use the built-in template' }).click()
  await expect(page.getByText('Built-in', { exact: true })).toBeVisible()
  await expect(blocks.getByRole('listitem')).toHaveCount(7)
  const [template] = await owner.api.listPrintTemplates(gid)
  expect(template).toMatchObject({ publishedVersion: 1 })
  expect(template?.active).toBeFalsy()
})
