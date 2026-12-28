export const COLORS = {
  μπλε: '#123a7a',
  πράσινο: '#17543b',
  μπορντό: '#7a1b33',
  πετρόλ: '#0c5460',
  ανθρακί: '#2b3038',
};

export const PLACEHOLDER_DOMAIN = 'example.gr';

const LEGAL_FORMS = ['ΙΚΕ', 'Μονοπρόσωπη ΙΚΕ', 'ΕΠΕ', 'Μονοπρόσωπη ΕΠΕ', 'ΑΕ', 'ΟΕ', 'ΕΕ'];
const CONTRIBUTIONS = ['κεφαλαιακή', 'εξωκεφαλαιακή', 'εγγυητική'];
const RESERVED_SLUGS = ['www', 'mail', 'ftp', 'api', 'admin'];

const TOP_KEYS = ['domain', 'companies'];
const COMPANY_KEYS = [
  'slug', 'name', 'legal_form', 'gemi', 'municipality', 'address', 'partners', 'managers',
  'capital', 'guarantee_contributions', 'in_liquidation', 'afm', 'email', 'phone', 'color', 'demo',
];
const ADDRESS_KEYS = ['street', 'postal_code', 'city'];
const PARTNER_KEYS = ['name', 'address', 'contribution'];
const CAPITAL_KEYS = ['amount', 'fully_paid'];

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const SLUG = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d ()-]{8,20}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isAmount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export const isIke = (company) => ['ΙΚΕ', 'Μονοπρόσωπη ΙΚΕ'].includes(company.legal_form);
export const contributionsOf = (partner) => [partner.contribution ?? []].flat();

/** Checks the parsed companies.yaml. Errors must stop the build, warnings must not. */
export function validate(data) {
  const errors = [];
  const warnings = [];

  if (!isObject(data)) return { errors: ['Το αρχείο δεν έχει τη σωστή μορφή.'], warnings };
  unknownKeys(data, TOP_KEYS, 'αρχείο', errors);

  if (typeof data.domain !== 'string' || !DOMAIN.test(data.domain)) {
    errors.push('domain: λείπει ή δεν είναι έγκυρο (π.χ. etaireies.gr, χωρίς https://).');
  } else if (data.domain === PLACEHOLDER_DOMAIN) {
    warnings.push(`domain: είναι ακόμα η προσωρινή τιμή ${PLACEHOLDER_DOMAIN}.`);
  }

  if (!Array.isArray(data.companies) || data.companies.length === 0) {
    errors.push('companies: χρειάζεται τουλάχιστον μία εταιρεία.');
    return { errors, warnings };
  }

  const seen = { slug: new Set(), gemi: new Set() };
  data.companies.forEach((company, i) => {
    const label = isObject(company) && isText(company.slug) ? company.slug : `εταιρεία ${i + 1}`;
    if (!isObject(company)) {
      errors.push(`${label}: δεν έχει τη σωστή μορφή.`);
      return;
    }
    checkCompany(
      company,
      (message) => errors.push(`${label}: ${message}`),
      (message) => warnings.push(`${label}: ${message}`),
    );
    for (const key of ['slug', 'gemi']) {
      if (!isText(company[key])) continue;
      if (seen[key].has(company[key])) errors.push(`${label}: το ${key} «${company[key]}» υπάρχει ήδη σε άλλη εταιρεία.`);
      seen[key].add(company[key]);
    }
  });

  return { errors, warnings };
}

function checkCompany(c, error, warn) {
  for (const key of Object.keys(c)) {
    if (!COMPANY_KEYS.includes(key)) error(`άγνωστο πεδίο «${key}».`);
  }

  if (typeof c.slug !== 'string' || !SLUG.test(c.slug)) {
    error('slug: μόνο λατινικά πεζά, αριθμοί και παύλες (έως 63 χαρακτήρες).');
  } else if (RESERVED_SLUGS.includes(c.slug)) {
    error(`slug: το «${c.slug}» είναι δεσμευμένο.`);
  }

  if (!isText(c.name)) error('name: λείπει η επωνυμία.');
  if (!isText(c.municipality)) error('municipality: λείπει ο δήμος έδρας.');
  if (!LEGAL_FORMS.includes(c.legal_form)) {
    error(`legal_form: πρέπει να είναι ένα από: ${LEGAL_FORMS.join(', ')}.`);
  }

  digits(c.gemi, 'gemi', /^\d+$/, 'μόνο ψηφία', error);
  if (/^\d+$/.test(c.gemi) && typeof c.gemi === 'string' && (c.gemi.length < 9 || c.gemi.length > 12)) {
    warn(`gemi: έχει ${c.gemi.length} ψηφία, ενώ συνήθως έχει 9 έως 12. Έλεγξέ το.`);
  }

  if (isObject(c.address)) {
    nestedKeys(c.address, ADDRESS_KEYS, 'address', error);
    if (!isText(c.address.street)) error('address.street: λείπει η οδός και ο αριθμός.');
    if (!isText(c.address.city)) error('address.city: λείπει η πόλη.');
    digits(c.address.postal_code, 'address.postal_code', /^\d{3} ?\d{2}$/, '5 ψηφία', error);
  } else {
    error('address: λείπει η διεύθυνση.');
  }

  checkPeople(c, error);

  if (c.capital !== undefined) {
    if (!isObject(c.capital) || !isAmount(c.capital.amount)) {
      error('capital.amount: πρέπει να είναι αριθμός, π.χ. 10000 ή 1500.50.');
    } else {
      nestedKeys(c.capital, CAPITAL_KEYS, 'capital', error);
      flag(c.capital.fully_paid, 'capital.fully_paid', error);
    }
  } else if (isIke(c)) {
    warn('capital: λείπει το εταιρικό κεφάλαιο. Το άρθρο 47 του ν. 4072/2012 το ζητά για τις ΙΚΕ.');
  }

  if (c.guarantee_contributions !== undefined && !isAmount(c.guarantee_contributions)) {
    error('guarantee_contributions: πρέπει να είναι αριθμός, π.χ. 5000.');
  }
  if (isIke(c) && Array.isArray(c.partners)) {
    const hasGuarantor = c.partners.some((p) => isObject(p) && contributionsOf(p).includes('εγγυητική'));
    if (hasGuarantor && !c.guarantee_contributions) {
      warn('υπάρχει εταίρος με εγγυητική εισφορά, αλλά το σύνολο εγγυητικών εισφορών είναι 0.');
    }
    if (!hasGuarantor && c.guarantee_contributions > 0) {
      warn('υπάρχει ποσό εγγυητικών εισφορών, αλλά κανένας εταίρος με εγγυητική εισφορά.');
    }
  }

  flag(c.in_liquidation, 'in_liquidation', error);
  flag(c.demo, 'demo', error);
  if (c.afm !== undefined) digits(c.afm, 'afm', /^\d{9}$/, '9 ψηφία', error);
  if (c.phone !== undefined) digits(c.phone, 'phone', PHONE, 'έγκυρο τηλέφωνο', error);
  if (c.email !== undefined && (typeof c.email !== 'string' || !EMAIL.test(c.email))) {
    error('email: δεν είναι έγκυρο.');
  }
  if (c.color !== undefined && !Object.hasOwn(COLORS, c.color)) {
    error(`color: πρέπει να είναι ένα από: ${Object.keys(COLORS).join(', ')}.`);
  }
  if (LEGAL_FORMS.includes(c.legal_form) && !isIke(c)) {
    warn(`τα υποχρεωτικά στοιχεία ελέγχονται μόνο για ΙΚΕ. Επιβεβαίωσε τι χρειάζεται για ${c.legal_form}.`);
  }
}

function checkPeople(c, error) {
  const required = isIke(c);

  if (c.partners === undefined ? required : !Array.isArray(c.partners) || c.partners.length === 0) {
    error('partners: χρειάζεται τουλάχιστον ένας εταίρος.');
  } else {
    (c.partners ?? []).forEach((p, i) => {
      const at = `partners[${i + 1}]`;
      if (!isObject(p)) return error(`${at}: χρειάζεται name, address και contribution.`);
      nestedKeys(p, PARTNER_KEYS, at, error);
      if (!isText(p.name)) error(`${at}.name: λείπει.`);
      if (required ? !isText(p.address) : p.address !== undefined && !isText(p.address)) {
        error(`${at}.address: λείπει η διεύθυνση.`);
      }
      const kinds = contributionsOf(p);
      if ((required && kinds.length === 0) || kinds.some((k) => !CONTRIBUTIONS.includes(k))) {
        error(`${at}.contribution: πρέπει να είναι ${CONTRIBUTIONS.join(', ')}.`);
      }
    });
    if (c.legal_form?.startsWith?.('Μονοπρόσωπη') && c.partners?.length > 1) {
      error('partners: η εταιρεία είναι μονοπρόσωπη, αλλά έχει περισσότερους εταίρους.');
    }
  }

  if (c.managers === undefined ? required : !Array.isArray(c.managers) || c.managers.length === 0) {
    error('managers: χρειάζεται τουλάχιστον ένας διαχειριστής.');
  } else if ((c.managers ?? []).some((m) => !isText(m))) {
    error('managers: κάθε γραμμή πρέπει να είναι ένα ονοματεπώνυμο.');
  }
}

function digits(value, field, pattern, expected, error) {
  if (typeof value === 'number') error(`${field}: βάλ' το σε εισαγωγικά, για να μη χαθούν μηδενικά.`);
  else if (typeof value !== 'string' || !pattern.test(value)) error(`${field}: χρειάζεται ${expected}.`);
}

function flag(value, field, error) {
  if (value !== undefined && typeof value !== 'boolean') error(`${field}: πρέπει να είναι true ή false.`);
}

function nestedKeys(object, allowed, path, error) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) error(`άγνωστο πεδίο «${path}.${key}».`);
  }
}

function unknownKeys(object, allowed, label, errors) {
  nestedKeys(object, allowed, label, (message) => errors.push(message));
}
