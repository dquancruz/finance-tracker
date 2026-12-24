import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';

const API_URL = 'http://127.0.0.1:39998';
// a throwaway account on a throwaway database
const PASSWORD = randomUUID();

/** A new browser session on Movements, once its live connection is open. */
async function openSession(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');

  // `ready` is the server saying this socket is in its room
  const live = page
    .waitForEvent('websocket')
    .then((socket) =>
      socket.waitForEvent('framereceived', (frame) =>
        String(frame.payload).startsWith('42["ready"'),
      ),
    );
  await page.goto('/movements');
  await live;
  await expect(
    page.getByRole('button', { name: 'New movement' }),
  ).toBeVisible();
  return page;
}

test('a movement recorded in one session appears in the other', async ({
  browser,
  request,
}) => {
  const email = `two-sessions-${Date.now()}@example.com`;
  const registered = await request.post(`${API_URL}/auth/register`, {
    data: { name: 'Two Sessions', email, password: PASSWORD },
  });
  expect(registered.ok()).toBeTruthy();
  const { user } = (await registered.json()) as {
    user: { accessToken: string };
  };
  const account = await request.post(`${API_URL}/accounts`, {
    headers: { Authorization: `Bearer ${user.accessToken}` },
    data: { name: 'Wallet', type: 'cash' },
  });
  expect(account.ok()).toBeTruthy();

  const first = await openSession(browser, email);
  const second = await openSession(browser, email);
  // gone after a reload, which is what must not happen
  await second.evaluate(() => {
    document.body.dataset['sameDocument'] = 'yes';
  });
  // its list has already loaded, empty: only an event can change that
  await expect(second.getByText('No movements yet')).toBeVisible();

  await first.getByRole('button', { name: 'New movement' }).click();
  await first.getByLabel('Amount (GTQ)').fill('12.50');
  await first.getByLabel('Note').fill('Coffee beans');
  await first.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(first.getByText('Coffee beans')).toBeVisible();

  await expect(second.getByText('Coffee beans')).toBeVisible();
  await expect(second.locator('body')).toHaveAttribute(
    'data-same-document',
    'yes',
  );

  await first.context().close();
  await second.context().close();
});
