const optionalSecrets = [
  "CHAT_API_PROTOCOL",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_MODEL",
  "ANTHROPIC_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_MODEL",
  "OPENAI_API_KEY",
  "ADMIN_API_TOKEN",
  "ASSISTANT_DAILY_CALLS",
];

const enabledSecrets = new Set(
  (process.env.SMARTPICK_SECRETS ?? "").split(",").map((name) => name.trim()),
);

export default {
  worker: {
    name: "smart-pick",
    entrypoint: "./server/index.ts",
    compatibilityDate: "2026-12-01",
    env: {
      ...Object.fromEntries(
        optionalSecrets
          .filter((name) => enabledSecrets.has(name))
          .map((name) => [name, { type: "secret" }]),
      ),
      DB: {
        type: "d1",
        name: "smart-pick",
        id: "e1a401f5-277b-46d1-b02e-48c484a7781e",
      },
      ...(process.env.SMARTPICK_AI === "1"
        ? { AI: { type: "ai", dev: { remote: true } } }
        : {}),
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
  },
};
