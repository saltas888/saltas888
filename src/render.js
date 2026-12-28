import { COLORS, contributionsOf, isIke } from './validate.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ENTITIES[ch]);

const euroFormat = new Intl.NumberFormat('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const euros = (amount) => `${euroFormat.format(amount)}\u00a0€`;

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Lets "Παπαδόπουλος" and "ΠΑΠΑΔΟΠΟΥΛΟΣ" count as the same person. */
const nameKey = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

export const siteUrl = (company, domain) => `https://${company.slug}.${domain}`;

/** The public registry lists companies by their number without leading zeros. */
export const gemiUrl = (company) =>
  `https://publicity.businessportal.gr/company/${company.gemi.replace(/^0+(?=\d)/, '')}`;

export function renderPage(company, domain) {
  const url = siteUrl(company, domain);
  const name = escapeHtml(company.name);
  const { street, postal_code, city } = company.address;
  const address = escapeHtml(`${street}, ${postal_code} ${city}`);
  const isAe = company.legal_form === 'ΑΕ';

  const facts = [
    ['Επωνυμία', name],
    ['Αριθμός ΓΕΜΗ', escapeHtml(company.gemi)],
    company.afm && ['ΑΦΜ', escapeHtml(company.afm)],
    ['Έδρα', escapeHtml(company.municipality)],
    ['Διεύθυνση', address],
    isIke(company) && ['Εγγυητικές εισφορές', euros(company.guarantee_contributions ?? 0)],
    company.in_liquidation && ['Κατάσταση', 'Υπό εκκαθάριση'],
    ['Εταιρική ιστοσελίδα', `<a href="${url}">${url}</a>`],
  ].filter(Boolean);

  const registry = [
    company.capital && [isAe ? 'Μετοχικό κεφάλαιο' : 'Εταιρικό κεφάλαιο', capitalText(company.capital)],
    ['Καταχώριση στο ΓΕΜΗ', `<a href="${gemiUrl(company)}">Δες την εταιρεία στο ΓΕΜΗ</a>`],
  ].filter(Boolean);

  const contact = [
    company.phone && ['Τηλέφωνο', `<a href="tel:${escapeHtml(company.phone.replace(/[^\d+]/g, ''))}">${escapeHtml(company.phone)}</a>`],
    company.email && ['Email', `<a href="mailto:${escapeHtml(company.email)}">${escapeHtml(company.email)}</a>`],
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<meta name="description" content="Εταιρικά στοιχεία: ${name}, αριθμός ΓΕΜΗ ${escapeHtml(company.gemi)}.">
<meta name="theme-color" content="${COLORS[company.color ?? 'μπλε']}">
${company.demo ? '<meta name="robots" content="noindex">\n' : ''}<link rel="canonical" href="${url}/">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
${company.demo ? '<p class="demo">Δοκιμαστική σελίδα με φανταστικά στοιχεία</p>\n' : ''}<header>
<div class="wrap">
${company.in_liquidation ? '<p class="status">Υπό εκκαθάριση</p>\n' : ''}<h1>${name}</h1>
<p class="gemi">Αριθμός ΓΕΜΗ <strong>${escapeHtml(company.gemi)}</strong></p>
</div>
</header>
<main class="wrap">
${section('Στοιχεία εταιρείας', definitions(facts))}
${company.partners ? section(isAe ? 'Μέτοχοι' : 'Εταίροι', partnersTable(company.partners)) : ''}
${company.managers ? section(isAe ? 'Διοίκηση' : 'Διαχείριση', managersList(company)) : ''}
${contact.length ? section('Επικοινωνία', definitions(contact)) : ''}
${section(company.capital ? 'Κεφάλαιο και ΓΕΜΗ' : 'ΓΕΜΗ', definitions(registry))}
</main>
<footer><div class="wrap">${name}</div></footer>
</body>
</html>
`;
}

export function renderIcon(company) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${COLORS[company.color ?? 'μπλε']}"/><path d="M9 25V8h9v17M18 14h5v11M7 25h18M12.5 12h2M12.5 16h2M12.5 20h2" fill="none" stroke="#fff" stroke-width="2"/></svg>\n`;
}

export const renderCss = (template, company) =>
  template.replace('__BRAND__', COLORS[company.color ?? 'μπλε']);

const section = (title, body) => `<section>
<h2>${title}</h2>
${body}
</section>`;

const definitions = (rows) => `<dl>
${rows.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join('\n')}
</dl>`;

const capitalText = ({ amount, fully_paid }) =>
  euros(amount) + (fully_paid ? ', ολοσχερώς καταβεβλημένο' : '');

function partnersTable(partners) {
  const columns = [
    ['Ονοματεπώνυμο ή επωνυμία', (p) => p.name],
    ['Διεύθυνση', (p) => p.address ?? ''],
    ['Κατηγορία εισφοράς', (p) => capitalise(contributionsOf(p).join(', '))],
  ].filter(([, value]) => partners.some((p) => value(p)));

  return `<table>
<thead><tr>${columns.map(([title]) => `<th scope="col">${title}</th>`).join('')}</tr></thead>
<tbody>
${partners.map((p) => `<tr>${columns.map(([title, value]) => `<td data-label="${title}">${escapeHtml(value(p))}</td>`).join('')}</tr>`).join('\n')}
</tbody>
</table>`;
}

function managersList({ managers, partners = [], legal_form }) {
  const partnerNames = new Set(partners.map((p) => nameKey(p.name)));
  const role = (manager) => {
    if (legal_form === 'ΑΕ') return '';
    if (!partnerNames.has(nameKey(manager))) return 'Διαχειριστής';
    return partners.length === 1 ? 'Μοναδικός εταίρος και διαχειριστής' : 'Εταίρος και διαχειριστής';
  };
  return `<ul>
${managers.map((m) => `<li><strong>${escapeHtml(m)}</strong>${role(m) && ` <span>${role(m)}</span>`}</li>`).join('\n')}
</ul>`;
}
