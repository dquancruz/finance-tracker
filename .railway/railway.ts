/**
 * The Railway project: two services built from this repository.
 * MongoDB is on Atlas, so there is no database here.
 *
 * Apply with `railway config plan` and `railway config apply`; see
 * docs/deployment/deploy-guide.md.
 *
 * `preserve()` means the value lives only in Railway: it is typed in the
 * dashboard and never written here. A dashboard variable that is missing from
 * this file is planned for deletion, so declare new ones here first.
 */
import {
  defineRailway,
  github,
  preserve,
  project,
  service,
} from "railway/iac";

const source = github("dquancruz/finance-tracker", { branch: "main" });

const restart = {
  restartPolicyType: "ON_FAILURE",
  restartPolicyMaxRetries: 10,
} as const;

export default defineRailway(() => {
  const api = service("api", {
    source,
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/api/Dockerfile" },
    healthcheck: "/health",
    healthcheckTimeout: 300,
    deploy: restart,
    env: {
      NODE_ENV: "production",
      PORT: "3001",
      TZ: "America/Guatemala",
      MONGODB_URI: preserve(),
      JWT_SECRET: preserve(),
      INTERNAL_API_SECRET: preserve(),
      CORS_ORIGIN: preserve(),
      ALLOWED_EMAILS: preserve(),
      // optional: leave unset in the dashboard if unused
      GOOGLE_CLIENT_ID: preserve(),
      THROTTLE_TTL_MS: preserve(),
      THROTTLE_LIMIT: preserve(),
      ADMIN_EMAIL: preserve(),
      ADMIN_PASSWORD: preserve(),
      ADMIN_NAME: preserve(),
    },
  });

  const web = service("web", {
    source,
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/web/Dockerfile" },
    healthcheck: "/",
    healthcheckTimeout: 300,
    deploy: restart,
    env: {
      PORT: "3000",
      AUTH_TRUST_HOST: "true",
      NEXT_PUBLIC_API_URL: preserve(),
      NEXT_PUBLIC_WS_URL: preserve(),
      NEXTAUTH_URL: preserve(),
      NEXTAUTH_SECRET: preserve(),
      INTERNAL_API_SECRET: preserve(),
      // optional: Google sign-in
      GOOGLE_CLIENT_ID: preserve(),
      GOOGLE_CLIENT_SECRET: preserve(),
    },
  });

  return project("finance-tracker", {
    resources: [api, web],
    // Railway sets these itself: never plan to delete them
    variables: { ignore: ["RAILWAY_*"] },
  });
});
