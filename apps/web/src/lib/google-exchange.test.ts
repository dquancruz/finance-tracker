import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EmailNotAllowedError,
  exchangeGoogleToken,
  loginErrorMessage,
} from "./google-exchange";

describe("exchangeGoogleToken", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const respond = (status: number, body: unknown = {}) =>
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })),
    );

  it("tells a refused email apart from other failures", async () => {
    respond(403);
    await expect(exchangeGoogleToken("t")).rejects.toBeInstanceOf(
      EmailNotAllowedError,
    );

    respond(500);
    await expect(exchangeGoogleToken("t")).rejects.not.toBeInstanceOf(
      EmailNotAllowedError,
    );
  });
});

describe("loginErrorMessage", () => {
  it("only explains the codes it knows", () => {
    expect(loginErrorMessage("EmailNotAllowed")).toMatch(/not allowed/);
    expect(loginErrorMessage("<script>")).toBeNull();
    expect(loginErrorMessage(null)).toBeNull();
  });
});
