import { expect, test, type Page } from '@playwright/test';

const MEMBER_PHONE = process.env.E2E_MEMBER_PHONE || '13800000001';
const MEMBER_PASSWORD = process.env.E2E_MEMBER_PASSWORD || 'pass12345';
const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME || 'admin@example.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'pass12345';

async function loginMember(page: Page) {
  await page.goto('/login');
  await page.getByPlaceholder('注册手机号').fill(MEMBER_PHONE);
  await page.getByPlaceholder('至少 8 位').fill(MEMBER_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
}

async function loginAdmin(page: Page) {
  await page.goto('/admin.html');
  await page.locator('input').nth(0).fill(ADMIN_USERNAME);
  await page.locator('input[type=password]').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
}

test('member sees notifications and can create/revoke an invite link', async ({ page }) => {
  await loginMember(page);

  await page.locator('.notify-button').click();
  await expect(page.locator('.notify-panel')).toBeVisible();
  await expect(page.locator('.notify-panel .drawer-name')).toHaveText('通知');
  await page.locator('.notify-panel .icon-btn').click();

  const listResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/invite-links') &&
      response.request().method() === 'GET' &&
      response.ok(),
  );
  await page.locator('.app-actions').getByRole('button', { name: '发注册链接' }).click();
  await listResponse;
  await expect(page.locator('.invite-panel')).toBeVisible();

  const activeRows = page.locator('.invite-row.invite-active');
  const before = await activeRows.count();
  const create = page.getByRole('button', { name: '新建链接' });

  if (await create.isEnabled()) {
    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/invite-links') &&
        response.request().method() === 'POST' &&
        response.ok(),
    );
    await create.click();
    await created;
    await expect.poll(() => activeRows.count()).toBe(before + 1);

    page.once('dialog', (dialog) => dialog.accept());
    const deleted = page.waitForResponse(
      (response) =>
        response.url().includes('/api/invite-links/') &&
        response.request().method() === 'DELETE' &&
        response.ok(),
    );
    await activeRows.first().locator('.invite-revoke').click();
    await deleted;
    await expect.poll(() => activeRows.count()).toBe(before);
  }
});

test('admin can open the standalone console, links panel and default rank setting', async ({ page }) => {
  await loginAdmin(page);

  await page.locator('.admin-gear').click();
  await page.getByRole('menuitem', { name: '注册链接' }).click();
  await expect(page.locator('.admin-side-panel')).toBeVisible();
  await expect(page.locator('.admin-side-panel .drawer-name')).toHaveText('注册链接');
  await page.locator('.admin-side-panel .icon-btn').click();

  await page.locator('.admin-gear').click();
  await page.getByRole('menuitem', { name: '职级管理' }).click();
  const select = page.locator('.rank-default-field select');
  await expect(select).toBeVisible();
  await expect(select.locator('option').first()).toBeAttached();
  await expect.poll(async () => select.locator('option').count()).toBeGreaterThan(0);
  await expect.poll(async () => select.inputValue()).not.toBe('');
});
