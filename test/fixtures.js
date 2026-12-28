export const company = (overrides = {}) => {
  const base = {
    slug: 'dokimi',
    name: 'ΔΟΚΙΜΗ Ι.Κ.Ε.',
    legal_form: 'ΙΚΕ',
    gemi: '000000000001',
    municipality: 'Δήμος Δοκιμής',
    address: { street: 'Οδός 1', postal_code: '00000', city: 'Δοκιμή' },
    capital: { amount: 1000, fully_paid: true },
    partners: [{ name: 'Άλφα Βήτα', address: 'Οδός 2, 00000 Δοκιμή', contribution: 'κεφαλαιακή' }],
    managers: ['Άλφα Βήτα'],
    ...overrides,
  };
  return Object.fromEntries(Object.entries(base).filter(([, value]) => value !== undefined));
};

export const file = (...companies) => ({ domain: 'dokimi-domain.gr', companies });
