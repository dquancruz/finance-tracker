import { expect, test } from "@playwright/test";

test.describe("route protection", () => {
  test("redirects an unauthenticated visitor from /dashboard to /login", async ({
    page,
  }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login(\?|$)/);
    // middleware.ts sets callbackUrl so the user lands back where they
    // started once they've signed in.
    await expect(page).toHaveURL(/callbackUrl=%2Fdashboard/);
  });

  test("redirects an unauthenticated visitor from a nested route to /login", async ({
    page,
  }) => {
    await page.goto("/movements/anything");

    await expect(page).toHaveURL(/\/login\?/);
    await expect(page).toHaveURL(/callbackUrl=%2Fmovements%2Fanything/);
  });

  // signed out, the redirect lands on the login page of the new screen
  for (const [from, to] of [
    ["/expenses", "movements"],
    ["/expenses/new?type=installment", "movements"],
    ["/installments", "debts"],
  ]) {
    test(`sends the retired ${from} to /${to}`, async ({ page }) => {
      await page.goto(from!);

      await expect(page).toHaveURL(new RegExp(`callbackUrl=%2F${to}(&|$)`));
    });
  }

  test("protects the accounts screen", async ({ page }) => {
    await page.goto("/accounts");

    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Faccounts$/);
  });

  test("protects the movements screen", async ({ page }) => {
    await page.goto("/movements");

    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fmovements$/);
  });

  test("protects the debts screen", async ({ page }) => {
    await page.goto("/debts");

    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdebts$/);
  });

  test("does not redirect away from the public /login and /register pages", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/register");
    await expect(page).toHaveURL(/\/register$/);
  });
});
