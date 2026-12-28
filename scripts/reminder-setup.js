const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const envPath = path.join(process.cwd(), ".env.local");
const tokenKey = "LEET_REMINDER_TOKEN";

function generateToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function readEnvFile(filePath = envPath) {
  if (!fs.existsSync(filePath)) return "";
  return fs.readFileSync(filePath, "utf8");
}

function findToken(contents) {
  const line = contents
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith(`${tokenKey}=`));
  return line?.slice(tokenKey.length + 1).trim() || null;
}

function writeToken(contents, token, force = false) {
  const lines = contents.split(/\r?\n/);
  const index = lines.findIndex((entry) => entry.trim().startsWith(`${tokenKey}=`));

  if (index >= 0) {
    if (!force) return contents;
    lines[index] = `${tokenKey}=${token}`;
    return lines.join("\n");
  }

  const prefix = contents.trimEnd();
  return `${prefix}${prefix ? "\n" : ""}${tokenKey}=${token}\n`;
}

function ensureReminderToken({ filePath = envPath, force = false } = {}) {
  const contents = readEnvFile(filePath);
  const existing = findToken(contents);
  if (existing && !force) {
    return { token: existing, created: false, filePath };
  }

  const token = generateToken();
  fs.writeFileSync(filePath, writeToken(contents, token, force), { mode: 0o600 });
  return { token, created: true, filePath };
}

function printNextSteps(result) {
  console.log(result.created ? "Created LEET_REMINDER_TOKEN in .env.local." : "LEET_REMINDER_TOKEN already exists in .env.local.");
  console.log("Read the token privately from .env.local. Never share it or commit it.");
}

if (require.main === module) {
  const force = process.argv.includes("--force");
  printNextSteps(ensureReminderToken({ force }));
}

module.exports = {
  ensureReminderToken,
  findToken,
  writeToken,
};
