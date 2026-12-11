import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const proxyKeys = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY"];

export async function windowsLaunchEnvironment(inherited = process.env, run = execFileAsync) {
  const env = { ...inherited };
  const present = new Set(Object.keys(env).map(key => key.toUpperCase()));
  const missing = proxyKeys.filter(key => !present.has(key));
  if (!missing.length) return env;

  // A background companion can outlive updates to the Windows user's environment.
  const command = [
    "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
    "$settings = @{}",
    `foreach ($key in @(${missing.map(key => "'" + key + "'").join(",")})) {`,
    "  $value = [Environment]::GetEnvironmentVariable($key, 'User')",
    "  if ($value) { $settings[$key] = $value }",
    "}",
    "$settings | ConvertTo-Json -Compress",
  ].join("\n");
  try {
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command],
      { windowsHide:true, timeout:3500 });
    const saved = JSON.parse(stdout);
    for (const key of missing) {
      if (typeof saved?.[key] === "string" && saved[key].trim()) env[key] = saved[key];
    }
  } catch {}
  return env;
}
