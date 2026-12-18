import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EmailNotAllowedError,
  exchangeGoogleToken,
  googleSignInFailure,
} from "./google-exchange";
import { EMAIL_NOT_ALLOWED_PATH, loginErrorMessage } from "./login-error";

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

  it("returns the API user and rejects a malformed body", async () => {
    const user = {
      id: "1",
      email: "a@example.com",
      name: "A",
      accessToken: "token",
    };
    respond(201, { user });
    await expect(exchangeGoogleToken("t")).resolves.toEqual({ user });

    respond(201, {});
    await expect(exchangeGoogleToken("t")).rejects.toThrow(/invalid user/);
  });

  it("passes the client headers on to the API", async () => {
    respond(403);
    await expect(
      exchangeGoogleToken("t", { "x-client-ip": "203.0.113.7" }),
    ).rejects.toThrow();

    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/auth/google",
      expect.objectContaining({
        headers: expect.objectContaining({ "x-client-ip": "203.0.113.7" }),
      }),
    );
  });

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

describe("googleSignInFailure", () => {
  it("explains a refused email and fails closed on anything else", () => {
    expect(googleSignInFailure(new EmailNotAllowedError())).toBe(
      EMAIL_NOT_ALLOWED_PATH,
    );
    expect(googleSignInFailure(new Error("boom"))).toBe(false);
  });
});

describe("loginErrorMessage", () => {
  it("only explains the codes it knows", () => {
    expect(loginErrorMessage("EmailNotAllowed")).toMatch(/not allowed/);
    expect(loginErrorMessage("<script>")).toBeNull();
    expect(loginErrorMessage(null)).toBeNull();
  });
});
