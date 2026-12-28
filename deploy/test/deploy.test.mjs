import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { DEPLOY_DIR, loadSites } from "../scripts/companies.mjs";
import worker, { slugFromHostname } from "../src/worker.js";

const root = mkdtempSync(join(tmpdir(), "company-sites-"));
const PORT = 8799;
let dev;

function writeSites(dir, yaml, slugs) {
  mkdirSync(join(dir, "data"), { recursive: true });
  writeFileSync(join(dir, "data/companies.yaml"), yaml);
  for (const slug of slugs) {
    mkdirSync(join(dir, "dist", slug, "assets"), { recursive: true });
    writeFileSync(join(dir, "dist", slug, "index.html"), `<!doctype html><title>${slug}</title>`);
    writeFileSync(join(dir, "dist", slug, "assets/style.css"), `/* ${slug} */`);
  }
}

function get(host, path = "/", method = "GET") {
  return new Promise((resolve, reject) => {
    request({ host: "127.0.0.1", port: PORT, path, method, headers: { Host: `${host}:${PORT}` } }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    })
      .on("error", reject)
      .end();
  });
}

before(async () => {
  writeSites(root, "domain: sites-test.gr\ncompanies:\n  - slug: alpha\n  - slug: beta-2\n", ["alpha", "beta-2"]);
  const env = { ...process.env, SITES_ROOT: root, CI: "1", WRANGLER_SEND_METRICS: "false" };
  const prepared = spawnSync("node", ["scripts/prepare.mjs"], { cwd: DEPLOY_DIR, env, encoding: "utf8" });
  assert.equal(prepared.status, 0, prepared.stderr);

  // Detached, so the whole process group (npx, wrangler, workerd) can be stopped together.
  dev = spawn("npx", ["wrangler", "dev", "--config", "wrangler.local.json", "--port", String(PORT)], {
    cwd: DEPLOY_DIR,
    env,
    detached: true,
    stdio: "ignore",
  });
  for (let i = 0; i < 120; i++) {
    if (await get("alpha.localhost").then(() => true, () => false)) return;
    await sleep(500);
  }
  throw new Error("wrangler dev did not start");
});

after(() => {
  if (dev?.pid) process.kill(-dev.pid, "SIGTERM");
  rmSync(root, { recursive: true, force: true });
  for (const file of ["wrangler.generated.json", "wrangler.local.json"]) rmSync(join(DEPLOY_DIR, file), { force: true });
});

test("the generated config routes the wildcard of the domain", () => {
  const config = JSON.parse(readFileSync(join(DEPLOY_DIR, "wrangler.generated.json"), "utf8"));
  assert.deepEqual(config.routes, [{ pattern: "*.sites-test.gr/*", zone_name: "sites-test.gr" }]);
  assert.equal(config.vars.BASE_DOMAIN, "sites-test.gr");
  assert.equal(config.workers_dev, false);
});

test("each subdomain serves its own site and assets", async () => {
  for (const slug of ["alpha", "beta-2"]) {
    const page = await get(`${slug}.localhost`);
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"], /^text\/html/);
    assert.match(page.headers["content-security-policy"], /default-src 'none'/);
    assert.ok(page.body.includes(`<title>${slug}</title>`));

    const css = await get(`${slug}.localhost`, "/assets/style.css");
    assert.equal(css.status, 200);
    assert.match(css.headers["content-type"], /^text\/css/);
    assert.equal(css.body, `/* ${slug} */`);
  }
});

test("conditional requests and HEAD work", async () => {
  const head = await get("alpha.localhost", "/", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.ok(head.headers.etag);
});

test("unknown companies, paths and other companies' files give a 404", async () => {
  for (const [host, path] of [
    ["gamma.localhost", "/"],
    ["www.alpha.localhost", "/"],
    ["localhost", "/"],
    ["localhost", "/alpha/index.html"],
    ["alpha.localhost", "/missing"],
    ["alpha.localhost", "/beta-2/index.html"],
    ["alpha.localhost", "/%2e%2e/beta-2/index.html"],
    ["alpha.localhost", "/..%2fbeta-2/index.html"],
  ]) {
    const response = await get(host, path);
    assert.equal(response.status, 404, `${host}${path}`);
    assert.match(response.body, /Η σελίδα δεν βρέθηκε/);
  }
});

test("hostnames map to a slug only one level below the domain", () => {
  assert.equal(slugFromHostname("alpha.sites-test.gr", "sites-test.gr"), "alpha");
  for (const host of ["sites-test.gr", "a.b.sites-test.gr", "alpha.evil.gr", "alphasites-test.gr"]) {
    assert.equal(slugFromHostname(host, "sites-test.gr"), null, host);
  }
});

test("plain HTTP redirects to HTTPS on the real domain", async () => {
  const response = await worker.fetch(new Request("http://alpha.sites-test.gr/x?y=1"), { BASE_DOMAIN: "sites-test.gr" });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), "https://alpha.sites-test.gr/x?y=1");
});

test("a broken build or bad data stops the deploy", () => {
  const cases = [
    ["domain: a.gr\ncompanies: []\n", [], /no companies/],
    ["domain: a.gr\ncompanies:\n  - slug: one\n", [], /is missing/],
    ["domain: a.gr\ncompanies:\n  - slug: Bad_Slug\n", [], /Invalid slug/],
    ["domain: a.gr\ncompanies:\n  - slug: one\n  - slug: one\n", ["one"], /used twice/],
    ["domain: https://a.gr\ncompanies:\n  - slug: one\n", ["one"], /invalid domain/],
  ];
  for (const [yaml, slugs, message] of cases) {
    const dir = mkdtempSync(join(tmpdir(), "company-sites-bad-"));
    writeSites(dir, yaml, slugs);
    assert.throws(() => loadSites(dir), message);
    rmSync(dir, { recursive: true });
  }
});

test("the DNS script creates the wildcard record once and never edits an existing one", async () => {
  const calls = [];
  let records = [];
  let zones = [{ id: "z1" }];
  const api = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    calls.push(req.method);
    let result = req.url.startsWith("/zones?") ? zones : records;
    if (req.method === "POST") {
      result = JSON.parse(body);
      records = [result];
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: true, result }));
  }).listen(0, "127.0.0.1");
  await once(api, "listening");

  const run = async () => {
    const child = spawn("node", ["scripts/ensure-dns.mjs"], {
      cwd: DEPLOY_DIR,
      env: {
        ...process.env,
        SITES_ROOT: root,
        CLOUDFLARE_API_TOKEN: "test",
        CLOUDFLARE_API_BASE_URL: `http://127.0.0.1:${api.address().port}`,
      },
    });
    const [code] = await once(child, "exit");
    return code;
  };

  try {
    assert.equal(await run(), 0);
    assert.equal(records[0].name, "*.sites-test.gr");
    assert.equal(records[0].proxied, true);
    assert.equal(await run(), 0);
    assert.equal(calls.filter((method) => method === "POST").length, 1);

    records = [{ type: "A", proxied: false }];
    assert.equal(await run(), 1);
    zones = [];
    assert.equal(await run(), 1);
    assert.ok(calls.every((method) => method === "GET" || method === "POST"));
    assert.equal(calls.filter((method) => method === "POST").length, 1);
  } finally {
    api.close();
  }
});
