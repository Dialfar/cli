import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const operations = Object.values(JSON.parse(readFileSync(new URL("../openapi.json", import.meta.url), "utf8")).paths).flatMap((methods) => Object.values(methods));

/** A stand-in for the API that records each request and answers with `reply(request)`. */
async function api(reply = () => [200, { data: {} }]) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const chunk of req) body += chunk;
    const request = { method: req.method, url: req.url, authorization: req.headers.authorization, body: body ? JSON.parse(body) : undefined };
    requests.push(request);
    const [status, json] = reply(request);
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => server.close() };
}
const run = (args, env = {}) => new Promise((resolve) => {
  execFile(process.execPath, [bin, ...args], { env: { PATH: process.env.PATH, DIALFAR_CONFIG_DIR: mkdtempSync(join(tmpdir(), "dialfar-cli-")), ...env } },
    (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
});

test("one command per operation, named noun:verb", async () => {
  const { stdout } = await run(["--help"]);
  const commands = [...stdout.matchAll(/^  ([a-z-]+:[a-z-]+)/gm)].map((m) => m[1]);
  assert.equal(operations.length, 17);
  assert.equal(commands.filter((name) => !name.startsWith("auth:") && !name.startsWith("mcp:")).length, 17);
  for (const name of ["numbers:lookup", "countries:list", "countries:get", "estimates:create", "support-numbers:search", "balance:get", "calls:list", "calls:get",
    "calls:transcript", "contacts:list", "contacts:save", "call-lists:list", "call-lists:get", "call-lists:create", "phone-numbers:list", "phone-numbers:available", "messages:list"])
    assert.ok(commands.includes(name), name);
});

test("requests: the key, query flags, path arguments and bodies from flags or --json", async () => {
  const server = await api();
  const env = { DIALFAR_API_KEY: "df_test", DIALFAR_API_URL: server.url };
  await run(["numbers:lookup", "--number", "+44 20 7946 0958", "--carrierRateUsd", "2.5"], env);
  await run(["calls:get", "call_1"], env);
  await run(["contacts:save", "--phone", "+4312345678", "--name", "Hotel Vienna", "--tags", "travel,hotel"], env);
  await run(["estimates:create", "--json", '{"calls":[{"countryOrNumber":"Japan","minutes":5}]}'], env);
  server.close();
  const [lookup, call, contact, estimate] = server.requests;
  assert.equal(lookup.authorization, "Bearer df_test");
  const asked = new URL(lookup.url, "http://x");
  assert.deepEqual([asked.pathname, asked.searchParams.get("number"), asked.searchParams.get("carrierRateUsd")], ["/api/v1/numbers/lookup", "+44 20 7946 0958", "2.5"]);
  assert.deepEqual([call.method, call.url], ["GET", "/api/v1/calls/call_1"]);
  assert.deepEqual([contact.method, contact.url, contact.body], ["POST", "/api/v1/contacts", { phone: "+4312345678", name: "Hotel Vienna", tags: ["travel", "hotel"] }]);
  assert.deepEqual(estimate.body, { calls: [{ countryOrNumber: "Japan", minutes: 5 }] });
});

test("output: JSON on stdout; the API's error on stderr with exit 1; a usage error with exit 2", async () => {
  const envelope = { error: { code: "forbidden", message: "This key lacks the permission 'calls:make'. Create a key with it in Settings." } };
  const server = await api((request) => (request.url.startsWith("/api/v1/calls") ? [403, envelope] : [200, { data: { balance: "$9.68", walletType: "personal" } }]));
  const env = { DIALFAR_API_KEY: "df_test", DIALFAR_API_URL: server.url };
  const ok = await run(["balance:get"], env);
  assert.deepEqual([ok.code, JSON.parse(ok.stdout)], [0, { data: { balance: "$9.68", walletType: "personal" } }]);
  const refused = await run(["calls:list"], env);
  assert.deepEqual([refused.code, refused.stdout, JSON.parse(refused.stderr)], [1, "", envelope]);
  const usage = await run(["numbers:lookup", "--carrierRateUsd", "cheap"], env);
  assert.deepEqual([usage.code, JSON.parse(usage.stderr).error.code], [2, "usage"]);
  const choice = await run(["support-numbers:search", "--category", "shop"], env);
  assert.equal(choice.code, 2);
  assert.equal((await run(["--help"], env)).code, 0);
  const check = await run(["auth:check"], env);
  assert.deepEqual(JSON.parse(check.stdout), { ok: true, wallet: "personal", key: "df_test…", source: "env", apiUrl: server.url });
  server.close();
});

test("the key: stored with auth:set in a file only its owner can read, removed with auth:logout, required otherwise", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dialfar-cli-")), env = { DIALFAR_CONFIG_DIR: dir };
  const missing = await run(["balance:get"], env);
  assert.deepEqual([missing.code, JSON.parse(missing.stderr).error.code], [2, "no_api_key"]);
  const set = JSON.parse((await run(["auth:set", "--key", "df_abcdefghijklmnop"], env)).stdout);
  assert.deepEqual([set.key, set.file], ["df_abcd…", join(dir, "config.json")]);
  assert.equal(statSync(set.file).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(set.file, "utf8")).apiKey, "df_abcdefghijklmnop");
  await run(["auth:logout"], env);
  assert.equal(JSON.parse(readFileSync(set.file, "utf8")).apiKey, undefined);
});

test("auth:login: the browser hands the key to this terminal; another state is refused; Cancel fails the login", async () => {
  const server = await api(() => [200, { data: { walletType: "personal" } }]);
  const dir = mkdtempSync(join(tmpdir(), "dialfar-cli-"));
  /** Starts the login without a browser and plays the browser's part: `visit(url)` gets the page the CLI printed. */
  const login = (visit) => new Promise((resolve) => {
    const child = spawn(process.execPath, [bin, "auth:login", "--no-open", "--timeout", "20", "--app-url", "https://dialfar.example", "--name", "Test laptop", "--scope", "read"],
      { env: { PATH: process.env.PATH, DIALFAR_CONFIG_DIR: dir, DIALFAR_API_URL: server.url } });
    let stdout = "", stderr = "", visited = false;
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", async (chunk) => {
      stderr += chunk;
      const url = /https:\/\/dialfar\.example\S+/.exec(stderr)?.[0];
      if (url && !visited) { visited = true; await visit(new URL(url)); }
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
  const done = await login(async (url) => {
    assert.deepEqual([url.pathname, url.searchParams.get("name"), url.searchParams.get("scope")], ["/cli/authorize", "Test laptop", "read"]);
    const callback = `http://127.0.0.1:${url.searchParams.get("port")}/callback`;
    assert.equal((await fetch(`${callback}?state=someone-elses-state&key=df_stolen`)).status, 400);
    assert.equal((await fetch(`${callback}?state=${url.searchParams.get("state")}&key=df_fromthebrowser123`)).status, 200);
  });
  assert.equal(done.code, 0, done.stderr);
  assert.deepEqual(JSON.parse(done.stdout), { ok: true, wallet: "personal", key: "df_from…", scope: "read", file: join(dir, "config.json") });
  assert.equal(JSON.parse(readFileSync(join(dir, "config.json"), "utf8")).apiKey, "df_fromthebrowser123");
  const cancelled = await login((url) => fetch(`http://127.0.0.1:${url.searchParams.get("port")}/callback?state=${url.searchParams.get("state")}&error=denied`));
  assert.deepEqual([cancelled.code, JSON.parse(cancelled.stderr.trim().split("\n").at(-1)).error.code], [1, "login_failed"]);
  server.close();
});

test("mcp:config prints each client's setup with the key", async () => {
  const env = { DIALFAR_API_KEY: "df_test" };
  assert.equal((await run(["mcp:config"], env)).stdout.trim(), 'claude mcp add --transport http dialfar https://dialfar.com/api/mcp --header "Authorization: Bearer df_test"');
  assert.deepEqual(JSON.parse((await run(["mcp:config", "--client", "cursor"], env)).stdout), { mcpServers: { dialfar: { url: "https://dialfar.com/api/mcp", headers: { Authorization: "Bearer df_test" } } } });
});
