// Checks that every site answers over HTTPS. The first deploy may wait for DNS and the certificate.
import { setTimeout as sleep } from "node:timers/promises";
import { loadSites } from "./companies.mjs";

const { domain, slugs } = loadSites();
const deadline = Date.now() + 5 * 60_000;

async function check(slug) {
  const url = `https://${slug}.${domain}/`;
  for (;;) {
    let problem;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      await response.body?.cancel();
      if (response.ok) return console.log(`OK ${url}`);
      problem = `HTTP ${response.status}`;
    } catch (error) {
      problem = error.cause?.message ?? error.message;
    }
    if (Date.now() > deadline) throw new Error(`${url}: ${problem}`);
    await sleep(10_000);
  }
}

const results = await Promise.allSettled(slugs.map(check));
const failures = results.filter((r) => r.status === "rejected");
for (const { reason } of failures) console.error(`FAILED ${reason.message}`);
if (failures.length) process.exit(1);
