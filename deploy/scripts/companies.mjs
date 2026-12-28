import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const DEPLOY_DIR = fileURLToPath(new URL("..", import.meta.url));

// SITES_ROOT lets the tests point at a fixture instead of the real data.
export const ROOT = process.env.SITES_ROOT ?? join(DEPLOY_DIR, "..");

// Reserved for documentation (RFC 2606) or used as a placeholder in this repository.
const PLACEHOLDER_DOMAINS = new Set(["example.gr", "example.com", "example.org", "example.net"]);
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function isPlaceholder(domain) {
  return PLACEHOLDER_DOMAINS.has(domain);
}

/** Reads the domain and slugs, and throws unless every company has a built site. */
export function loadSites(root = ROOT) {
  const { domain, companies } = parse(readFileSync(join(root, "data/companies.yaml"), "utf8")) ?? {};

  const labels = typeof domain === "string" ? domain.split(".") : [];
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) {
    throw new Error(`data/companies.yaml: invalid domain ${JSON.stringify(domain)}`);
  }
  if (!Array.isArray(companies) || companies.length === 0) {
    throw new Error("data/companies.yaml: there are no companies, so a deploy would take every site down");
  }

  const slugs = companies.map((company) => company?.slug);
  for (const slug of slugs) {
    if (typeof slug !== "string" || !LABEL.test(slug)) {
      throw new Error(`Invalid slug ${JSON.stringify(slug)}: use a-z, 0-9 and inner hyphens, up to 63 characters`);
    }
    if (!existsSync(join(root, "dist", slug, "index.html"))) {
      throw new Error(`dist/${slug}/index.html is missing: run "npm run build" first`);
    }
  }
  const duplicate = slugs.find((slug, i) => slugs.indexOf(slug) !== i);
  if (duplicate) throw new Error(`Slug "${duplicate}" is used twice`);

  return { domain, slugs };
}
