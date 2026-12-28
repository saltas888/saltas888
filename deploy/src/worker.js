// One Worker serves every company site: <slug>.<BASE_DOMAIN>/path -> dist/<slug>/path

const SLUG = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
};

const NOT_FOUND_HTML = `<!doctype html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Η σελίδα δεν βρέθηκε</title>
</head>
<body>
<h1>Η σελίδα δεν βρέθηκε</h1>
<p>Ελέγξτε τη διεύθυνση και δοκιμάστε ξανά.</p>
</body>
</html>
`;

export function slugFromHostname(hostname, baseDomain) {
  // *.localhost is for local preview; the production route never matches it.
  for (const base of [baseDomain, "localhost"]) {
    const suffix = `.${base}`;
    if (hostname.endsWith(suffix)) {
      const label = hostname.slice(0, -suffix.length);
      return SLUG.test(label) ? label : null;
    }
  }
  return null;
}

function withHeaders(response) {
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    result.headers.set(name, value);
  }
  return result;
}

function notFound() {
  return withHeaders(
    new Response(NOT_FOUND_HTML, {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    }),
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.protocol === "http:" && url.hostname.endsWith(`.${env.BASE_DOMAIN}`)) {
      url.protocol = "https:";
      return Response.redirect(url.href, 301);
    }

    const slug = slugFromHostname(url.hostname, env.BASE_DOMAIN);
    if (!slug) return notFound();

    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const assetUrl = new URL(`/${slug}${path}`, "https://assets.local");
    const response = await env.ASSETS.fetch(new Request(assetUrl, request));
    return response.status === 404 ? notFound() : withHeaders(response);
  },
};
