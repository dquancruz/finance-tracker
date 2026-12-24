import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

// The API alone, on the real database: who reaches a goal, and what a
// simulation leaves behind
const API_URL = "http://127.0.0.1:39998";
const PASSWORD = randomUUID();

async function signUp(request: APIRequestContext, name: string) {
  const response = await request.post(`${API_URL}/auth/register`, {
    data: {
      name,
      email: `${name}-${Date.now()}@example.com`,
      password: PASSWORD,
    },
  });
  expect(response.ok()).toBeTruthy();
  const { user } = (await response.json()) as {
    user: { accessToken: string };
  };
  return { Authorization: `Bearer ${user.accessToken}` };
}

test("goals belong to their owner and a simulation writes nothing", async ({
  request,
}) => {
  const owner = await signUp(request, "goal-owner");
  const other = await signUp(request, "goal-other");

  const created = await request.post(`${API_URL}/goals`, {
    headers: owner,
    data: {
      name: "Trip",
      targetMinor: 120000,
      monthlyContributionMinor: 20000,
      targetDate: "2027-06-01",
    },
  });
  expect(created.status()).toBe(201);
  const goal = (await created.json()) as { _id: string; status: string };
  expect(goal.status).toBe("active");
  const url = `${API_URL}/goals/${goal._id}`;

  for (const response of [
    await request.get(url, { headers: other }),
    await request.get(`${url}/projection`, { headers: other }),
    await request.patch(url, { headers: other, data: { name: "Mine" } }),
    await request.delete(url, { headers: other }),
  ]) {
    expect(response.status()).toBe(404);
  }
  const theirs = await request.get(`${API_URL}/goals`, { headers: other });
  expect(await theirs.json()).toEqual({ data: [], nextCursor: null });

  const reached = await request.patch(url, {
    headers: owner,
    data: { currentMinor: 120000, targetDate: null },
  });
  expect(await reached.json()).toMatchObject({ status: "achieved" });
  expect(await reached.json()).not.toHaveProperty("targetDate");
  const back = await request.patch(url, {
    headers: owner,
    data: { currentMinor: 0 },
  });
  expect(await back.json()).toMatchObject({ status: "active", name: "Trip" });

  const snapshot = () =>
    Promise.all(
      ["goals", "debts", "transactions", "accounts"].map(async (path) =>
        (await request.get(`${API_URL}/${path}`, { headers: owner })).json(),
      ),
    );
  const before = await snapshot();
  const simulation = await request.post(`${API_URL}/simulations/installment`, {
    headers: owner,
    data: { amountMinor: 120000, numInstallments: 12 },
  });
  expect(simulation.status()).toBe(200);
  expect(await simulation.json()).toMatchObject({
    installmentMinor: 10000,
    goals: [{ id: goal._id, monthsBefore: 6, monthsAfter: 12 }],
  });
  const stranger = await request.post(`${API_URL}/simulations/installment`, {
    headers: other,
    data: { amountMinor: 120000, numInstallments: 12 },
  });
  expect(await stranger.json()).toMatchObject({ goals: [] });
  expect(await snapshot()).toEqual(before);

  expect((await request.delete(url, { headers: owner })).ok()).toBeTruthy();
  expect((await request.get(url, { headers: owner })).status()).toBe(404);
});
