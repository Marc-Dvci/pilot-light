import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 20_000,
  fullyParallel: true,
  workers: 3,
  reporter: "line",
  use: { baseURL: "http://localhost:4298", launchOptions: { args: ["--mute-audio"] } },
  webServer: {
    command: "npx vite preview --port 4298 --strictPort",
    url: "http://localhost:4298",
    reuseExistingServer: true,
  },
});
