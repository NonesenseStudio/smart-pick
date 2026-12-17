export default {
  worker: {
    name: "smart-pick",
    entrypoint: "./server/index.ts",
    compatibilityDate: "2026-12-01",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
  },
};
