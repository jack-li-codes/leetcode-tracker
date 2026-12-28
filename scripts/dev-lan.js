if (!process.argv.includes("--trusted-lan")) {
  console.error("LAN mode exposes the entire tracker over HTTP. Read README.md before enabling.");
  process.exit(1);
}

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const port = process.env.PORT || "3000";
const serviceName = process.env.LEET_REMINDER_SERVICE_NAME || "LeetTracker";
const serviceType = "_leetcode-review._tcp";
const nextBin = path.join(process.cwd(), "node_modules", ".bin", "next");

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

function spawnProcess(command, args) {
  return spawn(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
  });
}

loadEnvLocal();

if (!process.env.LEET_REMINDER_TOKEN) {
  console.error("LEET_REMINDER_TOKEN is missing. Run npm run reminder:setup first.");
  process.exit(1);
}

const next = spawnProcess(nextBin, ["dev", "-H", "0.0.0.0", "-p", port]);
const bonjour = spawnProcess("dns-sd", ["-R", serviceName, serviceType, "local.", port]);

function shutdown(signal) {
  next.kill(signal);
  bonjour.kill(signal);
}

next.on("exit", (code) => {
  bonjour.kill("SIGTERM");
  process.exit(code ?? 0);
});

bonjour.on("exit", (code) => {
  if (code && code !== 0) {
    console.error("Bonjour advertisement stopped unexpectedly.");
  }
});

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
