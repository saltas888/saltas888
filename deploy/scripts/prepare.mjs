// Checks the build and writes the Wrangler configs, so the domain lives only in data/companies.yaml.
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEPLOY_DIR, ROOT, isPlaceholder, loadSites } from "./companies.mjs";

const { domain, slugs } = loadSites();

const config = {
  name: "company-sites",
  main: "src/worker.js",
  compatibility_date: "2026-12-28",
  // Only the domain below serves the sites, not a public *.workers.dev copy.
  workers_dev: false,
  preview_urls: false,
  routes: [{ pattern: `*.${domain}/*`, zone_name: domain }],
  vars: { BASE_DOMAIN: domain },
  assets: {
    directory: join(ROOT, "dist"),
    binding: "ASSETS",
    run_worker_first: true,
    html_handling: "none",
    not_found_handling: "none",
  },
  observability: { enabled: true, traces: { enabled: true } },
};

function write(file, value) {
  writeFileSync(join(DEPLOY_DIR, file), `${JSON.stringify(value, null, 2)}\n`);
}

write("wrangler.generated.json", config);
// With a route, "wrangler dev" replaces every request's hostname, so <slug>.localhost needs a config without one.
write("wrangler.local.json", { ...config, routes: undefined });
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `placeholder=${isPlaceholder(domain)}\n`);
}
console.log(`${slugs.length} site(s) ready for *.${domain}: ${slugs.join(", ")}`);
