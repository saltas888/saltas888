// Creates the proxied wildcard DNS record that the Worker route needs. Never changes an existing record.
import { loadSites } from "./companies.mjs";

const API = process.env.CLOUDFLARE_API_BASE_URL ?? "https://api.cloudflare.com/client/v4";

async function call(path, init) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
  });
  const body = await response.json().catch(() => null);
  if (!body?.success) {
    const errors = body?.errors?.map((e) => `${e.code} ${e.message}`).join("; ");
    throw new Error(`Cloudflare API ${response.status} on ${path}: ${errors || "no details"}`);
  }
  return body.result;
}

const { domain } = loadSites();
const name = `*.${domain}`;

const [zone] = await call(`/zones?name=${encodeURIComponent(domain)}`);
if (!zone) {
  throw new Error(`The token sees no Cloudflare zone "${domain}": add the domain, or include it in the token's zone resources`);
}

const records = (await call(`/zones/${zone.id}/dns_records?name=${encodeURIComponent(name)}`)).filter((r) =>
  ["A", "AAAA", "CNAME"].includes(r.type),
);

if (records.length === 0) {
  // 100:: is a discard address. The Worker answers every request, so there is no origin server.
  await call(`/zones/${zone.id}/dns_records`, {
    method: "POST",
    body: JSON.stringify({ type: "AAAA", name, content: "100::", proxied: true, ttl: 1, comment: "Company sites Worker" }),
  });
  console.log(`Created the DNS record ${name}`);
} else if (records.every((r) => r.proxied)) {
  console.log(`The DNS record ${name} already exists`);
} else {
  throw new Error(`${name} exists but is not proxied, so requests skip the Worker. Turn on its proxy in Cloudflare DNS`);
}
