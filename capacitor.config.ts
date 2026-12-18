import type { CapacitorConfig } from "@capacitor/cli";

// The Android app opens the published Music Online site, so updates arrive without a new install.
const config: CapacitorConfig = {
  appId: "app.musiconline.player",
  appName: "Music Online",
  webDir: "capacitor-shell",
  server: {
    url: "https://songbird-cloud-library.lovable.app",
    cleartext: false,
  },
  android: { backgroundColor: "#232428" },
};

export default config;
