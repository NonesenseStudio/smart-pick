export default {
  worker: {
    name: "smart-pick",
    entrypoint: "./server/index.ts",
    compatibilityDate: "2026-12-01",
    env: {
      CHAT_API_PROTOCOL: { type: "secret" },
      ANTHROPIC_BASE_URL: { type: "secret" },
      ANTHROPIC_MODEL: { type: "secret" },
      ANTHROPIC_API_KEY: { type: "secret" },
      OPENAI_BASE_URL: { type: "secret" },
      OPENAI_MODEL: { type: "secret" },
      OPENAI_API_KEY: { type: "secret" },
      ADMIN_API_TOKEN: { type: "secret" },
      ASSISTANT_DAILY_CALLS: { type: "secret" },
      DB: { type: "d1", name: "smart-pick" },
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
