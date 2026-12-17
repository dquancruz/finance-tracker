import { describe, expect, it } from "vitest";
import { forwardedClientHeaders } from "./forwarded-client";

describe("forwardedClientHeaders", () => {
  const incoming = new Headers({ "x-real-ip": "203.0.113.7" });
  const env = {
    INTERNAL_API_SECRET: "s".repeat(32),
    RAILWAY_ENVIRONMENT_NAME: "production",
  };

  it("forwards the client IP with the shared secret", () => {
    expect(forwardedClientHeaders(incoming, env)).toEqual({
      "x-internal-secret": env.INTERNAL_API_SECRET,
      "x-client-ip": "203.0.113.7",
    });
  });

  it("sends nothing without a secret, off Railway or with no IP", () => {
    expect(
      forwardedClientHeaders(incoming, {
        ...env,
        INTERNAL_API_SECRET: undefined,
      }),
    ).toEqual({});
    expect(
      forwardedClientHeaders(incoming, {
        ...env,
        RAILWAY_ENVIRONMENT_NAME: undefined,
      }),
    ).toEqual({});
    expect(forwardedClientHeaders(new Headers(), env)).toEqual({});
  });
});
