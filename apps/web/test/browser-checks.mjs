import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const browserPaths = process.platform === 'win32'
  ? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe']
  : ['/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'];
const executablePath = process.env.BETOCH_BROWSER || browserPaths.find((candidate) => existsSync(candidate));
if (!executablePath) throw new Error('No Chromium browser was found. Set BETOCH_BROWSER to a Chrome or Edge executable path.');

const tinyPngSvg = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="%23d5b998"/></svg>';
const tinyPngSvg2 = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="%2360766c"/></svg>';

async function runAxe(page, label) {
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const violations = await page.evaluate(async () => (
    await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
  ).violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((node) => `${node.target.join(', ')} ${node.failureSummary || ''}`).join(' | ')}`));
  assert.deepEqual(violations, [], `${label} accessibility violations:\n${violations.join('\n')}`);
}

async function assertNoHorizontalOverflow(page, label) {
  const width = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert.ok(width.scroll <= width.client, `${label} horizontally overflows: ${JSON.stringify(width)}`);
}

const server = await createServer({ configFile: resolve('vite.config.ts'), server: { host: '127.0.0.1', port: 0, strictPort: false } });
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  let lastListingUrl;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.route('**/api/properties**', (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.pathname === '/api/properties') lastListingUrl = requestUrl;
    if (requestUrl.searchParams.get('neighborhood') === 'Nowhere') {
      return route.fulfill({ json: { properties: [], priceAssessments: {}, distancesKm: {}, pagination: { page: 1, pages: 0, total: 0, limit: 12 } } });
    }
    const currentPage = Number(requestUrl.searchParams.get('page') || 1);
    const property = currentPage === 1
      ? { _id: 'home-1', title: 'A bright home near Bole', rent: 24000, houseType: 'APARTMENT', bedrooms: 2, bathrooms: 1, neighborhood: { name: 'Bole', city: 'Addis Ababa' }, images: [tinyPngSvg], status: 'AVAILABLE' }
      : { _id: 'home-2', title: 'A quiet home near Kazanchis', rent: 28000, houseType: 'HOUSE', bedrooms: 3, bathrooms: 2, neighborhood: { name: 'Kazanchis', city: 'Addis Ababa' }, images: [], status: 'AVAILABLE' };
    return route.fulfill({ json: { properties: [property], priceAssessments: {}, distancesKm: {}, pagination: { page: currentPage, pages: 2, total: 13, limit: 12 } } });
  });
  await page.route('**/api/properties/landmarks', (route) => route.fulfill({ json: { landmarks: [{ _id: 'lm-1', name: 'Bole Medhanialem' }] } }));

  await page.goto(origin);
  await page.getByRole('heading', { level: 1, name: /Find a home/ }).waitFor();
  await page.getByRole('heading', { name: 'A bright home near Bole' }).waitFor();
  await page.getByRole('navigation', { name: 'Property search pages' }).getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'A quiet home near Kazanchis' }).waitFor();
  await page.getByText('Page 2 of 2 · 13 homes').waitFor();
  await page.getByRole('navigation', { name: 'Property search pages' }).getByRole('button', { name: 'Previous' }).click();
  await page.getByRole('heading', { name: 'A bright home near Bole' }).waitFor();

  await page.getByRole('button', { name: 'Open filters' }).click();
  await page.getByRole('group', { name: 'Property search filters' }).waitFor();
  await page.getByLabel('Maximum monthly rent').fill('30000');
  await page.getByLabel('Property type').selectOption('APARTMENT');
  await page.getByLabel('Near a landmark').selectOption('lm-1');
  assert.equal(await page.getByLabel('Maximum distance (km)').inputValue(), '5');
  const filteredListings = page.waitForResponse((response) => {
    const requestUrl = new URL(response.url());
    return requestUrl.pathname === '/api/properties' && requestUrl.searchParams.get('maxRent') === '30000';
  });
  await page.getByRole('button', { name: /Show matching homes/ }).click();
  await filteredListings;
  assert.equal(lastListingUrl.searchParams.get('maxRent'), '30000');
  assert.equal(lastListingUrl.searchParams.get('houseType'), 'APARTMENT');
  assert.equal(lastListingUrl.searchParams.get('landmark'), 'lm-1');
  assert.equal(lastListingUrl.searchParams.get('maxDistanceKm'), '5');

  const clearedListings = page.waitForResponse((response) => {
    const requestUrl = new URL(response.url());
    return requestUrl.pathname === '/api/properties' && !requestUrl.searchParams.has('maxRent');
  });
  await page.getByRole('button', { name: 'Clear search' }).click();
  await clearedListings;
  assert.equal(lastListingUrl.searchParams.has('maxRent'), false, 'clear search removes applied filters');

  await page.getByLabel('Search neighborhood').fill('Nowhere');
  await page.getByRole('button', { name: /Find a home/ }).click();
  await page.getByRole('heading', { name: 'No homes match those filters.' }).waitFor();
  await page.getByRole('button', { name: /Show all available homes/ }).click();
  await page.getByRole('heading', { name: 'A bright home near Bole' }).waitFor();

  await assertNoHorizontalOverflow(page, 'Home mobile');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Find a home' }).waitFor();
  await page.getByRole('button', { name: 'Close menu' }).click();

  await page.setViewportSize({ width: 768, height: 1024 });
  await assertNoHorizontalOverflow(page, 'Home tablet');
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertNoHorizontalOverflow(page, 'Home desktop');
  await page.setViewportSize({ width: 390, height: 844 });

  await runAxe(page, 'Home');

  await page.route('**/api/properties/home-1', (route) => route.fulfill({
    json: {
      property: {
        _id: 'home-1',
        title: 'A bright home near Bole',
        description: 'A comfortable two bedroom apartment near local shops and transit.',
        rent: 24000,
        houseType: 'APARTMENT',
        bedrooms: 2,
        bathrooms: 1,
        neighborhood: { name: 'Bole', city: 'Addis Ababa' },
        landmarks: [{ landmark: { _id: 'lm-1', name: 'Bole Medhanialem' }, distanceKm: 0.8 }],
        images: [tinyPngSvg, tinyPngSvg2],
        status: 'AVAILABLE',
      },
      priceAssessment: { label: 'NOT ENOUGH DATA', averageRent: null, disclaimer: 'Estimate based on platform listings.' },
    },
  }));
  await page.goto(`${origin}/properties/home-1`);
  await page.getByRole('heading', { name: 'A bright home near Bole' }).waitFor();
  await page.getByText('1 bathroom').waitFor();
  await page.getByText('Bole Medhanialem').waitFor();
  await page.getByRole('button', { name: 'View photo 2 of 2' }).click();
  await assertNoHorizontalOverflow(page, 'Property detail mobile');
  await runAxe(page, 'Property detail');

  await page.route('**/api/contact', (route) => route.fulfill({ status: 201, json: { message: 'Thanks for reaching out. The Betoch team will review your note.' } }));
  await page.goto(`${origin}/contact`);
  await page.locator('.contact-panel').waitFor();
  await page.getByLabel('Your name').fill('Aster Tesfaye');
  await page.getByLabel('Email address').fill('aster@example.com');
  await page.getByLabel('Subject').fill('Question about a listing');
  await page.getByLabel('Your message').fill('Please help me understand how to arrange a visit.');
  await page.getByRole('button', { name: /Send your message/ }).click();
  await page.getByRole('heading', { name: 'Thanks for reaching out.' }).waitFor();
  await assertNoHorizontalOverflow(page, 'Contact mobile');
  await runAxe(page, 'Contact');

  await page.unroute('**/api/contact');
  await page.route('**/api/auth/register', (route) => route.fulfill({ status: 201, json: { token: 'browser-test-token', user: { id: 'user-1', name: 'Aster Tesfaye', role: 'LANDLORD' } } }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: 'user-1', name: 'Aster Tesfaye', email: 'aster@example.com', role: 'LANDLORD' } } }));
  await page.route('**/api/visits', (route) => route.fulfill({ json: { visits: [] } }));
  await page.route('**/api/properties/mine', (route) => route.fulfill({ json: { properties: [{ _id: 'property-1', title: 'A home near Bole', rent: 24000, status: 'AVAILABLE' }] } }));
  await page.route('**/api/properties/mine/stats', (route) => route.fulfill({ json: { properties: { total: 1, available: 1, rented: 0, pending: 0 }, visits: { pending: 2 }, byProperty: { 'property-1': { total: 2, pending: 2 } } } }));
  await page.route('**/api/properties/neighborhoods', (route) => route.fulfill({ json: { neighborhoods: [{ _id: 'nb-1', name: 'Bole' }] } }));
  await page.goto(`${origin}/register`);
  await runAxe(page, 'Registration');
  await assertNoHorizontalOverflow(page, 'Registration mobile');
  await page.getByLabel('Your name').fill('Aster Tesfaye');
  await page.getByLabel('Phone number (optional)').fill('+251911000000');
  await page.getByRole('combobox').selectOption('LANDLORD');
  await page.getByLabel('Email address').fill('aster@example.com');
  await page.getByLabel('Password').fill('StrongPass123!');
  await page.getByRole('button', { name: /Create account/ }).click();
  await page.getByRole('heading', { name: 'Welcome, Aster Tesfaye.' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('betoch-token')), 'browser-test-token');
  await page.getByText('All listings').waitFor();
  await page.getByText(/2 visits · 2 pending/).waitFor();
  await runAxe(page, 'Landlord dashboard');

  await page.getByRole('link', { name: /Add a property/ }).click();
  await page.getByRole('heading', { name: 'Tell us about your home.' }).waitFor();
  await assertNoHorizontalOverflow(page, 'New property form mobile');
  await runAxe(page, 'New property form');

  await page.getByRole('link', { name: /Back to dashboard/ }).click();
  await page.getByRole('heading', { name: 'Welcome, Aster Tesfaye.' }).waitFor();
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.waitForURL(`${origin}/`);
  assert.equal(await page.evaluate(() => localStorage.getItem('betoch-token')), null, 'logout removes the session token');

  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { token: 'tenant-browser-token', user: { id: 'tenant-1', name: 'Dawit Bekele', role: 'TENANT' } } }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: 'tenant-1', name: 'Dawit Bekele', email: 'dawit@example.com', role: 'TENANT' } } }));
  await page.route('**/api/visits', (route) => route.fulfill({ json: { visits: [{ _id: 'visit-1', property: { title: 'A bright home near Bole', rent: 24000 }, status: 'PENDING', preferredAt: '2026-12-10T10:00:00.000Z', message: 'Looking forward to visiting.' }] } }));
  await page.goto(`${origin}/login`);
  await runAxe(page, 'Login');
  await page.getByLabel('Email address').fill('dawit@example.com');
  await page.getByLabel('Password').fill('StrongPass123!');
  await page.getByRole('button', { name: /Log in/ }).click();
  await page.getByRole('heading', { name: 'Welcome, Dawit Bekele.' }).waitFor();
  await page.getByText('Looking forward to visiting.').waitFor();
  await runAxe(page, 'Tenant dashboard');

  await page.addInitScript(() => localStorage.setItem('betoch-token', 'admin-browser-token'));
  await page.route('**/api/admin/stats', (route) => route.fulfill({ json: { users: 2, properties: 1, visits: 1, pendingProperties: 0, contactMessages: 1 } }));
  await page.route('**/api/admin/reports', (route) => route.fulfill({ json: { propertiesByStatus: [{ _id: 'AVAILABLE', count: 1 }], visitsByStatus: [], usersByRole: [{ _id: { role: 'TENANT', active: true }, count: 2 }], contactsByStatus: [] } }));
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: { users: [] } }));
  await page.route('**/api/admin/properties', (route) => route.fulfill({ json: { properties: [] } }));
  await page.route('**/api/admin/contacts', (route) => route.fulfill({ json: { contacts: [{ _id: 'contact-1', name: 'Aster Tesfaye', email: 'aster@example.com', subject: 'Question about a listing', message: 'Please help me understand how to arrange a visit.', status: 'NEW', createdAt: '2026-01-01T12:00:00.000Z' }] } }));
  let contactStatus;
  await page.route('**/api/admin/contacts/contact-1/status', async (route) => { contactStatus = route.request().postDataJSON().status; await route.fulfill({ json: { contact: { status: contactStatus } } }); });
  await page.goto(`${origin}/dashboard/admin`);
  await page.getByRole('heading', { name: 'Platform reports' }).waitFor();
  await page.getByText('Listings by status').waitFor();
  await assertNoHorizontalOverflow(page, 'Admin dashboard mobile');
  await runAxe(page, 'Admin dashboard');
  await page.getByText('Question about a listing · NEW').waitFor();
  await page.getByRole('button', { name: 'Mark reviewed' }).click();
  await page.waitForResponse((response) => response.url().includes('/api/admin/contacts/contact-1/status'));
  assert.equal(contactStatus, 'REVIEWED');

  assert.deepEqual(errors, [], `Browser console errors: ${errors.join('; ')}`);
  console.info('Browser checks passed: mobile/tablet/desktop responsive layouts, search filters/chips/empty-state/pagination, property gallery, login/tenant/landlord/property-form/contact/admin workflows, and axe WCAG 2.1 A/AA checks.');
} finally {
  await browser?.close();
  await server.close();
}
