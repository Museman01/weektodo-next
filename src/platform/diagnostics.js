import { init, BrowserTracing } from "@sentry/vue";

export function initializeDiagnostics() {
  init({
    dsn: process.env.VUE_APP_SENTRY_DNS,
    integrations: [new BrowserTracing({
      tracePropagationTargets: ["localhost", /^https:\/\/yourserver\.io\/api/],
    })],
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}
