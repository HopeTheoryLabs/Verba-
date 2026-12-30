import { expect, test } from '@playwright/test';

test('hospitality enquiry validates and prepares a reviewable email', async ({ page }) => {
  await page.goto('/hospitality');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'A clearer conversation starts at the front desk.',
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await page.getByRole('button', { name: /prepare email/i }).click();
  await expect(page.locator('#name:invalid')).toBeVisible();
  await page.getByLabel('Your name').fill('Sample Guest');
  await page.getByLabel('Work email').fill('sample@example.com');
  await page.getByLabel('Business name').fill('Sample Hotel');
  await page.getByLabel('Business type').selectOption('Hotel');
  const mailto = await page.evaluate(() => {
    const data = new FormData(document.querySelector('#demo-form') as HTMLFormElement);
    const build = (window as unknown as { buildHospitalityMailto: (data: FormData) => string })
      .buildHospitalityMailto;
    return build(data);
  });
  const url = new URL(mailto);
  expect(url.protocol).toBe('mailto:');
  expect(url.pathname).toBe('hopetheorylabs@gmail.com');
  expect(url.searchParams.get('body')).toContain('Business: Sample Hotel');
  expect(url.searchParams.get('body')).toContain('Work email: sample@example.com');
});

test('hospitality page offers a direct email fallback without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/hospitality');
  await expect(page.locator('noscript a')).toHaveAttribute('href', /mailto:hopetheorylabs@gmail\.com/);
  await expect(page.getByRole('button', { name: /prepare email/i })).toBeDisabled();
  await context.close();
});
