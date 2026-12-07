import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowDown, ArrowRight, Bath, BedDouble, Check, ChevronDown, Heart, MapPin, Menu, Search, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { api, formatHouseType, formatPriceLabel, formatStatus, imageUrl, neighborhoodName, statusTone, type Property } from './lib/api';
import { PropertyCard } from './components/PropertyCard';
import { Button } from './components/ui/button';

type LoadState = 'loading' | 'ready' | 'error';

export default function App() {
  return <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route path="/contact" element={<ContactPage />} />
    <Route path="/properties/:id" element={<PropertyPage />} />
    <Route path="/dashboard" element={<Dashboard />} />
    <Route path="/dashboard/new-property" element={<PropertyForm />} />
    <Route path="/dashboard/properties/:id/edit" element={<PropertyForm />} />
    <Route path="/dashboard/admin" element={<AdminDashboard />} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes>;
}

function NotFoundPage() {
  return <div className="dashboard-wrap">
    <header className="dash-header">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <Link className="text-link" to="/">Back to homes</Link>
    </header>
    <main className="dashboard-content">
      <div className="empty-state">
        <div className="empty-icon"><MapPin size={22} /></div>
        <div className="empty-copy">
          <span className="eyebrow">404 · PAGE NOT FOUND</span>
          <h1>We couldn’t find that page.</h1>
          <p>The page may have moved or the listing link may no longer be available.</p>
          <Link className="button button-dark" to="/">Back to Betoch <ArrowRight size={16} /></Link>
        </div>
      </div>
    </main>
  </div>;
}

function Home() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [assessments, setAssessments] = useState<Record<string, { label: string }>>({});
  const [distances, setDistances] = useState<Record<string, number>>({});
  const [state, setState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maxRent, setMaxRent] = useState('');
  const [houseType, setHouseType] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [landmark, setLandmark] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState('');
  const [landmarks, setLandmarks] = useState<{ _id: string; name: string }[]>([]);
  const [sort, setSort] = useState('newest');
  const [appliedFilters, setAppliedFilters] = useState({ query: '', maxRent: '', houseType: '', bedrooms: '', landmark: '', maxDistanceKm: '', sort: 'newest' });
  const searchBoxRef = useRef<HTMLFormElement>(null);
  const hasSession = Boolean(localStorage.getItem('betoch-token'));
  const effectiveDistance = landmark ? maxDistanceKm : '';
  const activeFilterCount = [maxRent, houseType, bedrooms, landmark, effectiveDistance, sort !== 'newest' ? sort : ''].filter(Boolean).length;
  const hasAnySearch = Boolean(query.trim() || activeFilterCount > 0 || appliedFilters.query || appliedFilters.maxRent || appliedFilters.houseType || appliedFilters.bedrooms || appliedFilters.landmark || appliedFilters.sort !== 'newest');

  async function loadListings(search = '', page = 1, filterOverrides: Partial<{ maxRent: string; houseType: string; bedrooms: string; landmark: string; maxDistanceKm: string; sort: string }> = {}) {
    setState('loading');
    setLoadError('');
    try {
      const filters = { maxRent, houseType, bedrooms, landmark, maxDistanceKm, sort, ...filterOverrides };
      const distanceParam = filters.landmark && filters.maxDistanceKm ? filters.maxDistanceKm : undefined;
      setAppliedFilters({ query: search, maxRent: filters.maxRent, houseType: filters.houseType, bedrooms: filters.bedrooms, landmark: filters.landmark, maxDistanceKm: distanceParam || '', sort: filters.sort });
      const { data } = await api.get<{ properties: Property[]; priceAssessments: Record<string, { label: string }>; distancesKm: Record<string, number>; pagination?: { page: number; pages: number; total: number } }>('/properties', {
        params: {
          page,
          limit: 12,
          neighborhood: search || undefined,
          maxRent: filters.maxRent || undefined,
          houseType: filters.houseType || undefined,
          bedrooms: filters.bedrooms || undefined,
          landmark: filters.landmark || undefined,
          maxDistanceKm: distanceParam,
          sort: filters.sort,
        },
      });
      setProperties(data.properties ?? []);
      setAssessments(data.priceAssessments ?? {});
      setDistances(data.distancesKm ?? {});
      setPagination(data.pagination ?? { page, pages: 0, total: data.properties?.length ?? 0 });
      setState('ready');
    } catch (e) {
      setLoadError(axiosMessage(e));
      setState('error');
    }
  }

  useEffect(() => {
    void loadListings();
    void api.get('/properties/landmarks').then(({ data }) => setLandmarks(data.landmarks)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!filtersOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setFiltersOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) setFiltersOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [filtersOpen]);

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    setFiltersOpen(false);
    void loadListings(query.trim(), 1);
    document.getElementById('homes')?.scrollIntoView({ behavior: 'smooth' });
  }

  function clearSearch() {
    setQuery(''); setMaxRent(''); setHouseType(''); setBedrooms(''); setLandmark(''); setMaxDistanceKm(''); setSort('newest'); setFiltersOpen(false);
    void loadListings('', 1, { maxRent: '', houseType: '', bedrooms: '', landmark: '', maxDistanceKm: '', sort: 'newest' });
  }

  function handleLandmarkChange(value: string) {
    setLandmark(value);
    if (value && !maxDistanceKm) setMaxDistanceKm('5');
    if (!value) setMaxDistanceKm('');
  }

  function removeFilterChip(key: 'query' | 'maxRent' | 'houseType' | 'bedrooms' | 'landmark' | 'sort') {
    const next = { ...appliedFilters };
    if (key === 'query') { setQuery(''); next.query = ''; }
    if (key === 'maxRent') { setMaxRent(''); next.maxRent = ''; }
    if (key === 'houseType') { setHouseType(''); next.houseType = ''; }
    if (key === 'bedrooms') { setBedrooms(''); next.bedrooms = ''; }
    if (key === 'landmark') { setLandmark(''); setMaxDistanceKm(''); next.landmark = ''; next.maxDistanceKm = ''; }
    if (key === 'sort') { setSort('newest'); next.sort = 'newest'; }
    void loadListings(next.query, 1, next);
  }

  const activeChips: Array<{ key: 'query' | 'maxRent' | 'houseType' | 'bedrooms' | 'landmark' | 'sort'; label: string }> = [];
  if (appliedFilters.query) activeChips.push({ key: 'query', label: `Neighborhood: ${appliedFilters.query}` });
  if (appliedFilters.maxRent) activeChips.push({ key: 'maxRent', label: `Up to ${Number(appliedFilters.maxRent).toLocaleString()} ETB` });
  if (appliedFilters.houseType) activeChips.push({ key: 'houseType', label: formatHouseType(appliedFilters.houseType) });
  if (appliedFilters.bedrooms) activeChips.push({ key: 'bedrooms', label: `${appliedFilters.bedrooms}${appliedFilters.bedrooms === '5' ? '+' : ''} bd` });
  if (appliedFilters.landmark) {
    const landmarkName = landmarks.find((item) => item._id === appliedFilters.landmark)?.name || 'Selected landmark';
    activeChips.push({ key: 'landmark', label: `Within ${appliedFilters.maxDistanceKm || '5'} km of ${landmarkName}` });
  }
  if (appliedFilters.sort !== 'newest') activeChips.push({ key: 'sort', label: appliedFilters.sort === 'price_asc' ? 'Rent: low to high' : 'Rent: high to low' });

  return <div className="site-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <nav id="main-navigation" className={mobileMenu ? 'nav-links nav-open' : 'nav-links'} aria-label="Main navigation">
        <a href="#homes" onClick={() => setMobileMenu(false)}>Find a home</a>
        <a href="#how" onClick={() => setMobileMenu(false)}>How it works</a>
        <a href="#about" onClick={() => setMobileMenu(false)}>About Betoch</a>
      </nav>
      <div className="nav-actions">
        {hasSession
          ? <><Link className="login-link" to="/contact">Contact</Link><Link className="button button-dark nav-cta" to="/dashboard">Dashboard <ArrowRight size={16} /></Link></>
          : <><Link className="login-link" to="/login">Log in</Link><Link className="button button-dark nav-cta" to="/register">List your property <ArrowRight size={16} /></Link></>}
      </div>
      <button className="menu-toggle" type="button" onClick={() => setMobileMenu(!mobileMenu)} aria-label={mobileMenu ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenu} aria-controls="main-navigation">{mobileMenu ? <X /> : <Menu />}</button>
    </header>

    <main id="main-content">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> A better way to find home</div>
          <h1>Find a home<br />in <em>Addis.</em></h1>
          <p className="hero-description">Explore real homes across Addis Ababa, compare monthly rents, and connect directly with local landlords.</p>
          <form className="search-box" ref={searchBoxRef} onSubmit={submitSearch}>
            <label className="search-input-wrap"><MapPinIcon /><span className="sr-only">Search by neighborhood</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Try Bole or Kazanchis" aria-label="Search neighborhood" /></label>
            <button className="button button-clay search-button" type="submit"><Search size={17} /><span>Find a home</span></button>
            <button className="filter-button" type="button" aria-label={filtersOpen ? 'Close filters' : 'Open filters'} aria-expanded={filtersOpen} aria-controls="search-filters-panel" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={18} />{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</button>
            {filtersOpen && <div className="search-filters" id="search-filters-panel" role="group" aria-label="Property search filters">
              <div className="filter-panel-heading"><div><strong>Refine your search</strong><span>Homes shown are currently available.</span></div><button className="filter-clear" type="button" onClick={clearSearch}>Clear all</button></div>
              <label>Maximum monthly rent <input type="number" min="1" placeholder="Any budget" value={maxRent} onChange={(e) => setMaxRent(e.target.value)} /></label>
              <label>Property type<select value={houseType} onChange={(e) => setHouseType(e.target.value)}><option value="">Any type</option><option value="APARTMENT">Apartment</option><option value="HOUSE">House</option><option value="STUDIO">Studio</option><option value="VILLA">Villa</option><option value="OTHER">Other</option></select></label>
              <label>Bedrooms<select value={bedrooms} onChange={(e) => setBedrooms(e.target.value)}><option value="">Any bedrooms</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}{n === 5 ? '+' : ''}</option>)}</select></label>
              <label>Near a landmark<select value={landmark} onChange={(e) => handleLandmarkChange(e.target.value)}><option value="">Any landmark</option>{landmarks.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
              <label>Maximum distance (km)<input type="number" min="0.1" max="100" step="0.1" placeholder={landmark ? 'e.g. 5' : 'Choose a landmark first'} value={maxDistanceKm} disabled={!landmark} required={Boolean(landmark)} onChange={(e) => setMaxDistanceKm(e.target.value)} /></label>
              <label>Sort homes<select value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Recently listed</option><option value="price_asc">Rent: low to high</option><option value="price_desc">Rent: high to low</option></select></label>
              <button className="button button-dark filter-apply" type="submit">Show matching homes <ArrowRight size={16} /></button>
            </div>}
          </form>
          <div className="hero-note"><ShieldCheck size={16} /> Listings from local landlords. No surprises.</div>
        </div>
        <div className="hero-art" role="img" aria-label="Illustration of an Addis Ababa home">
          <div className="sun-disc" /><div className="art-plant plant-one">♧</div><div className="art-plant plant-two">♧</div>
          <div className="art-building building-back"><div className="window-grid"><i /><i /><i /><i /></div></div>
          <div className="art-building building-front"><div className="roof" /><div className="front-window"><i /><i /></div><div className="front-door" /><div className="balcony" /></div>
          <div className="art-caption"><span>01 / 03</span><span>A place to begin again</span><ArrowDown size={16} /></div>
          <div className="hero-stamp"><span>made for</span><strong>Addis</strong><span>and the people in it</span></div>
        </div>
        <div className="hero-side-label">ADDIS ABABA · ETHIOPIA</div>
      </section>

      <section className="trust-strip" id="about">
        <span>Home search, made more human.</span><div><Check size={16} /> Local neighborhoods</div><div><Check size={16} /> Clear monthly prices</div><div><Check size={16} /> Direct landlord requests</div>
      </section>

      <section className="listings-section" id="homes">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> FIND YOUR PLACE</div>
            <h2>Homes across<br className="desktop-break" /> Addis Ababa.</h2>
            {state === 'ready' && <p className="results-count">{pagination.total} {pagination.total === 1 ? 'home' : 'homes'} to explore <span>·</span> Available now</p>}
          </div>
          {hasAnySearch && <button type="button" onClick={clearSearch} className="text-link clear-search">Clear search <X size={16} /></button>}
        </div>
        {activeChips.length > 0 && <div className="active-filters" aria-label="Applied filters">{activeChips.map((chip) => <button key={chip.key} type="button" className="filter-chip" onClick={() => removeFilterChip(chip.key)} aria-label={`Remove ${chip.label} filter`}><span>{chip.label}</span><X size={13} aria-hidden="true" /></button>)}</div>}
        {state === 'loading' && <div className="listing-message"><span className="spinner" /> Finding available homes…</div>}
        {state === 'error' && <div className="listing-message listing-error" role="alert"><p>{loadError || 'We couldn’t load homes right now.'}</p><button type="button" className="text-link" onClick={() => void loadListings(query.trim())}>Try again <ArrowRight size={16} /></button></div>}
        {state === 'ready' && properties.length === 0 && <div className="listing-message empty-state">
          <div className="empty-icon"><Heart size={20} /></div>
          <div className="empty-copy">
            <span className="eyebrow">{hasAnySearch ? 'NO MATCHING HOMES' : 'COMING SOON'}</span>
            <h3>{hasAnySearch ? 'No homes match those filters.' : 'Your next home is on its way.'}</h3>
            <p>{hasAnySearch ? 'Try increasing your monthly budget, clearing a neighborhood filter, or viewing all available homes across Addis Ababa.' : 'There aren’t any available listings just yet. Check back soon, or tell a landlord you know about Betoch.'}</p>
            {hasAnySearch
              ? <button type="button" onClick={clearSearch} className="button button-dark">Show all available homes <ArrowRight size={16} /></button>
              : <Link to="/register" className="text-link">I have a home to list <ArrowRight size={16} /></Link>}
          </div>
        </div>}
        {state === 'ready' && properties.length > 0 && <div className="property-grid">{properties.map((property) => <PropertyCard key={property._id} property={property} priceLabel={assessments[property._id]?.label} distanceKm={distances[property._id]} />)}</div>}
        {state === 'ready' && pagination.pages > 1 && <nav className="pagination" aria-label="Property search pages"><button type="button" className="row-action" disabled={pagination.page <= 1} onClick={() => { void loadListings(appliedFilters.query, pagination.page - 1); document.getElementById('homes')?.scrollIntoView({ behavior: 'smooth' }); }}>Previous</button><span>Page {pagination.page} of {pagination.pages} · {pagination.total} homes</span><button type="button" className="row-action" disabled={pagination.page >= pagination.pages} onClick={() => { void loadListings(appliedFilters.query, pagination.page + 1); document.getElementById('homes')?.scrollIntoView({ behavior: 'smooth' }); }}>Next</button></nav>}
      </section>

      <section className="how-section" id="how"><div className="how-intro"><div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> The Betoch way</div><h2>A little less<br /><em>looking.</em> A lot more<br />living.</h2><p>Moving is a big enough thing. Finding your place should feel a little easier.</p><a className="button button-light" href="#homes">Find your place <ArrowRight size={16} /></a></div><div className="steps"><div className="step"><span>01</span><div><h3>Start with what matters</h3><p>Look by neighborhood, budget, and the things that make a house feel like yours.</p></div><ChevronDown size={18} /></div><div className="step"><span>02</span><div><h3>See the whole picture</h3><p>Get clear monthly rent, home details, and useful context in one place.</p></div><ChevronDown size={18} /></div><div className="step"><span>03</span><div><h3>Make a real connection</h3><p>Ask for a visit directly and hear back from the person who knows the home best.</p></div><ChevronDown size={18} /></div></div></section>
    </main>
    <footer className="footer"><Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link><span>Made for finding home in Addis Ababa.</span><div><Link to="/login">Log in</Link><Link to="/register">Join Betoch</Link><Link to="/contact">Contact</Link></div><small>© 2026 Betoch</small></footer>
  </div>;
}

function MapPinIcon() { return <span className="pin-icon" aria-hidden="true"><MapPin /></span>; }

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<'TENANT' | 'LANDLORD'>('TENANT');

  useEffect(() => { setError(''); }, [mode]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    const payload: Record<string, string> = { email: String(form.get('email')), password: String(form.get('password')) };
    if (mode === 'register') Object.assign(payload, { name: String(form.get('name')), phone: String(form.get('phone') || ''), role });
    try {
      const { data } = await api.post('/auth/' + (mode === 'login' ? 'login' : 'register'), payload);
      localStorage.setItem('betoch-token', data.token);
      navigate('/dashboard');
    } catch (e) { setError(axiosMessage(e)); } finally { setBusy(false); }
  }
  return <main className="auth-layout"><Link className="brand auth-brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link><section className="auth-card"><div className="eyebrow"><span className="eyebrow-line" /> Welcome home</div><h1>{mode === 'login' ? 'Good to see you.' : 'Let’s find your place.'}</h1><p>{mode === 'login' ? 'Sign in to keep your home search moving.' : 'Join Betoch as a tenant or a local landlord.'}</p><form onSubmit={submit} className="auth-form">
    {mode === 'register' && <><label>Your name<input name="name" required minLength={2} maxLength={100} autoComplete="name" /></label><label>Phone number <span className="optional-label">(optional)</span><input name="phone" autoComplete="tel" /></label><label>I’m here as<select value={role} onChange={(e) => setRole(e.target.value as 'TENANT' | 'LANDLORD')}><option value="TENANT">Looking for a home</option><option value="LANDLORD">Listing a property</option></select></label></>}
    <label>Email address<input name="email" type="email" required maxLength={254} autoComplete="email" /></label><label>Password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
    {error && <div className="form-error" role="alert">{error}</div>}<Button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={16} /></Button>
  </form><div className="auth-switch">{mode === 'login' ? <>New to Betoch? <Link to="/register">Create an account</Link></> : <>Already have an account? <Link to="/login">Log in</Link></>}</div><Link className="auth-back" to="/">← Back to exploring</Link></section><div className="auth-aside"><span>BETOCH · ADDIS ABABA</span><blockquote>“A home is more than walls. It’s where your life gets to happen.”</blockquote><small>Find one that feels like yours.</small></div></main>;
}

export function ContactPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try { await api.post('/contact', values); setSent(true); }
    catch (e) { setError(axiosMessage(e)); }
    finally { setBusy(false); }
  }
  return <main className="contact-page"><header className="dash-header"><Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link><Link className="text-link" to="/">Back to homes</Link></header><section className="contact-panel"><div className="eyebrow"><span className="eyebrow-line" /> WE’RE HERE TO HELP</div><h1>Let’s talk.</h1><p>Questions about a listing, your account, or how Betoch works? Send us a note and our team will review it.</p>{sent ? <div className="contact-success" role="status"><h2>Thanks for reaching out.</h2><p>Your message has been sent to the Betoch team.</p><Link className="text-link" to="/">Back to finding a home <ArrowRight size={16} /></Link></div> : <form className="auth-form contact-form" onSubmit={submit}><label>Your name<input name="name" autoComplete="name" minLength={2} maxLength={100} required /></label><label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label><label>Subject<input name="subject" minLength={4} maxLength={160} required /></label><label>Your message<textarea name="message" rows={6} minLength={20} maxLength={3000} required /></label><label className="contact-honeypot" aria-hidden="true">Website<input name="website" autoComplete="off" tabIndex={-1} /></label>{error && <div className="form-error" role="alert">{error}</div>}<Button className="auth-submit" disabled={busy}>{busy ? 'Sending…' : 'Send your message'} <ArrowRight size={16} /></Button></form>}</section></main>;
}

function axiosMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.error || 'We could not reach Betoch. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge status-${statusTone(status)}`}>{formatStatus(status)}</span>;
}

function ContactInbox({ contacts, onUpdate }: { contacts: Record<string, unknown>[]; onUpdate: (id: string, status: string) => void }) {
  return <div className="dashboard-list"><h2>Contact messages</h2>{contacts.length === 0 ? <p className="dash-empty">No messages have come in.</p> : contacts.map((contact) => <article className="dash-row contact-row" key={String(contact._id)}><div><div className="row-title-line"><strong>{String(contact.subject)} · {String(contact.status)}</strong><StatusBadge status={String(contact.status)} /></div><span>{String(contact.name)} · {String(contact.email)} · {contact.createdAt ? new Date(String(contact.createdAt)).toLocaleString() : ''}</span><p className="contact-message-text">{String(contact.message)}</p></div>{contact.status !== 'RESOLVED' && <button type="button" className="row-action" onClick={() => onUpdate(String(contact._id), contact.status === 'NEW' ? 'REVIEWED' : 'RESOLVED')}>{contact.status === 'NEW' ? 'Mark reviewed' : 'Resolve'}</button>}</article>)}</div>;
}

function AdminReports({ reports }: { reports: Record<string, Array<Record<string, unknown>>> | null }) {
  const sections = [
    { title: 'Listings by status', rows: reports?.propertiesByStatus ?? [], label: (row: Record<string, unknown>) => String(row._id) },
    { title: 'Visits by status', rows: reports?.visitsByStatus ?? [], label: (row: Record<string, unknown>) => String(row._id) },
    { title: 'Users by role', rows: reports?.usersByRole ?? [], label: (row: Record<string, unknown>) => { const id = row._id as { role?: string; active?: boolean }; return `${id.role ?? 'Unknown'} · ${id.active ? 'Active' : 'Inactive'}`; } },
    { title: 'Contact messages', rows: reports?.contactsByStatus ?? [], label: (row: Record<string, unknown>) => String(row._id) },
  ];
  return <div className="dashboard-list"><h2>Platform reports</h2><div className="report-grid">{sections.map((section) => <section className="report-section" key={section.title}><h3>{section.title}</h3>{section.rows.length ? section.rows.map((row, index) => <div className="report-row" key={`${section.title}-${index}`}><span>{section.label(row)}</span><strong>{Number(row.count ?? 0)}</strong></div>) : <p className="dash-empty">No records yet.</p>}</section>)}</div></div>;
}

function localMinVisitDateTime(): string {
  const date = new Date(Date.now() + 3600000);
  const offsetMinutes = date.getTimezoneOffset();
  return new Date(date.getTime() - offsetMinutes * 60000).toISOString().slice(0, 16);
}

function PropertyPage() {
  const { id = '' } = useParams();
  const [property, setProperty] = useState<Property | null>(null);
  const [assessment, setAssessment] = useState<{ label: string; averageRent: number | null; disclaimer: string } | null>(null);
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [visitBusy, setVisitBusy] = useState(false);

  useEffect(() => {
    setProperty(null);
    setError('');
    setActivePhoto(0);
    void api.get(`/properties/${id}`).then(({ data }) => { setProperty(data.property); setAssessment(data.priceAssessment); }).catch((e) => setError(axiosMessage(e)));
  }, [id]);

  useEffect(() => {
    const token = localStorage.getItem('betoch-token');
    if (!token) { setViewerRole(null); return; }
    void api.get('/auth/me').then(({ data }) => setViewerRole(data.user?.role ?? null)).catch(() => setViewerRole(null));
  }, []);

  async function requestVisit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(''); setVisitBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api.post('/visits', { propertyId: id, preferredAt: new Date(String(form.get('preferredAt'))).toISOString(), message: String(form.get('message') || '') });
      formElement.reset();
      setMessage('Your visit request has been sent. You can track it from your dashboard.');
    } catch (e) { setMessage(axiosMessage(e)); }
    finally { setVisitBusy(false); }
  }

  const images = property?.images ?? [];
  const selectedPhoto = images[activePhoto] ?? images[0];

  return <div className="detail-shell">
    <header className="dash-header">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <Link className="text-link" to="/">← Back to homes</Link>
    </header>
    <main className="detail-wrap">
      {!property && !error && <div className="listing-message"><span className="spinner" /> Loading this home…</div>}
      {!property && error && <div className="listing-message listing-error" role="alert"><p>{error}</p><Link className="text-link" to="/">Back to available homes <ArrowRight size={16} /></Link></div>}
      {property && <div className="detail-grid">
        <div>
          <div className="detail-photo">
            {selectedPhoto
              ? <img className="detail-photo-img" src={imageUrl(selectedPhoto)} alt={`${property.title} — photo ${activePhoto + 1} of ${images.length}`} />
              : <div className="image-placeholder detail-placeholder" role="img" aria-label="No property photo available"><span className="placeholder-mark" aria-hidden="true">b.</span><span>Photo coming soon</span></div>}
          </div>
          {images.length > 1 && <div className="detail-thumbs" aria-label="Property photos">{images.map((img, idx) => <button key={img} type="button" className={idx === activePhoto ? 'detail-thumb active' : 'detail-thumb'} onClick={() => setActivePhoto(idx)} aria-label={`View photo ${idx + 1} of ${images.length}`} aria-current={idx === activePhoto ? 'true' : undefined}><img src={imageUrl(img)} alt="" /></button>)}</div>}
          <div className="eyebrow"><span className="eyebrow-line" /> {neighborhoodName(property.neighborhood)}, Addis Ababa</div>
          <h1>{property.title}</h1>
          <p className="detail-description">{property.description}</p>
          <div className="detail-facts">
            <span>{formatHouseType(property.houseType)}</span>
            <span><BedDouble size={14} aria-hidden="true" /> {property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} ${property.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`}</span>
            {property.bathrooms !== undefined && <span><Bath size={14} aria-hidden="true" /> {property.bathrooms} {property.bathrooms === 1 ? 'bathroom' : 'bathrooms'}</span>}
            <StatusBadge status={property.status} />
          </div>
          {property.landmarks && property.landmarks.length > 0 && <div className="detail-landmarks">
            <h2>Nearby landmarks</h2>
            <ul>{property.landmarks.map((entry, idx) => <li key={idx}><MapPin size={14} aria-hidden="true" /> <span>{typeof entry.landmark === 'string' ? entry.landmark : entry.landmark.name}</span><strong>{entry.distanceKm} km</strong></li>)}</ul>
          </div>}
        </div>
        <aside className="visit-card">
          <div className="property-price"><strong>{property.rent.toLocaleString()} <small>ETB</small></strong><span>/ month</span></div>
          {assessment && <div className="price-assessment"><strong>{formatPriceLabel(assessment.label)}</strong>{assessment.averageRent !== null && <span>Comparable average: {assessment.averageRent.toLocaleString()} ETB / month</span>}<small>{assessment.disclaimer}</small></div>}
          <h2>Come see it for yourself.</h2>
          <form onSubmit={requestVisit} className="auth-form">
            <label>Preferred visit time<input name="preferredAt" type="datetime-local" required min={localMinVisitDateTime()} /></label>
            <label>Message to the landlord<textarea name="message" rows={3} maxLength={1000} placeholder="Tell them a little about your visit" /></label>
            <button className="button button-clay auth-submit" disabled={visitBusy}>{visitBusy ? 'Sending request…' : 'Request a visit'} <ArrowRight size={16} /></button>
          </form>
          {message && <p role="status" className="form-feedback">{message}</p>}
          {!viewerRole && <Link className="text-link" to="/login">Sign in as a tenant to request a visit</Link>}
          {viewerRole === 'TENANT' && <Link className="text-link" to="/dashboard">View your visit requests</Link>}
          {(viewerRole === 'LANDLORD' || viewerRole === 'ADMIN') && <Link className="text-link" to="/dashboard">Switch to a tenant account to request a visit</Link>}
        </aside>
      </div>}
    </main>
  </div>;
}

function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<{ name: string; role: string; email?: string; phone?: string } | null>(null);
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [listings, setListings] = useState<Record<string, unknown>[]>([]);
  const [listingStats, setListingStats] = useState<{ properties: Record<string, number>; visits: Record<string, number>; byProperty: Record<string, Record<string, number>> } | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const token = localStorage.getItem('betoch-token');

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const headers = { Authorization: `Bearer ${token}` };
    void api.get('/auth/me', { headers }).then(({ data }) => setUser(data.user)).catch(() => { localStorage.removeItem('betoch-token'); navigate('/login'); });
  }, [token, navigate]);

  useEffect(() => {
    if (!token || !user) return;
    const headers = { Authorization: `Bearer ${token}` };
    const endpoint = user.role === 'TENANT' ? '/visits' : user.role === 'LANDLORD' ? '/visits' : '/admin/users';
    void api.get(endpoint, { headers }).then(({ data }) => setItems(user.role === 'ADMIN' ? data.users : data.visits)).catch((e) => setError(axiosMessage(e)));
    if (user.role === 'LANDLORD') void Promise.all([api.get('/properties/mine', { headers }), api.get('/properties/mine/stats', { headers })]).then(([propertyResult, statsResult]) => { setListings(propertyResult.data.properties); setListingStats(statsResult.data); }).catch((e) => setError(axiosMessage(e)));
  }, [token, user, refresh]);

  async function changeVisit(id: string, status: string) {
    try { await api.patch(`/visits/${id}/status`, { status }, { headers: { Authorization: `Bearer ${token}` } }); setRefresh((v) => v + 1); } catch (e) { setError(axiosMessage(e)); }
  }
  async function setAvailability(id: string, status: string) {
    try { await api.patch(`/properties/${id}`, { status }); setRefresh((v) => v + 1); } catch (e) { setError(axiosMessage(e)); }
  }
  async function archiveProperty(id: string) {
    if (!window.confirm('Remove this listing from the public search? Visit history will be kept.')) return;
    try { await api.delete(`/properties/${id}`); setRefresh((v) => v + 1); } catch (e) { setError(axiosMessage(e)); }
  }

  return <main className="dashboard-wrap">
    <header className="dash-header">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <div className="dash-header-actions">
        <Link className="text-link" to="/">Browse homes</Link>
        <button type="button" className="text-link" onClick={() => { localStorage.removeItem('betoch-token'); navigate('/'); }}>Log out</button>
      </div>
    </header>
    {!user
      ? <section className="dashboard-content"><div className="listing-message"><span className="spinner" /> Loading your dashboard…</div></section>
      : <section className="dashboard-content">
        <div className="eyebrow"><span className="eyebrow-line" /> {user.role} DASHBOARD</div>
        <h1>Welcome, {user.name}.</h1>
        <p className="dash-lead">{user.role === 'TENANT' ? 'Your home search and visit requests, all in one place.' : user.role === 'LANDLORD' ? 'Manage your homes and hear from people looking to visit.' : 'Keep the Betoch community in good shape.'}</p>
        {user.role === 'LANDLORD' && <Link className="button button-dark" to="/dashboard/new-property">Add a property <ArrowRight size={16} /></Link>}
        {user.role === 'ADMIN' && <Link className="button button-dark" to="/dashboard/admin">Open admin tools <ArrowRight size={16} /></Link>}
        {error && <div className="form-error" role="alert">{error}</div>}
        {user.role === 'LANDLORD' && <>
          <div className="stats-grid landlord-stats">{Object.entries({ 'All listings': listingStats?.properties.total ?? 0, Available: listingStats?.properties.available ?? 0, Rented: listingStats?.properties.rented ?? 0, 'Pending visits': listingStats?.visits.pending ?? 0 }).map(([label, value]) => <div className="stat-card" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
          <div className="dashboard-list">
            <h2>Your properties</h2>
            {listings.length === 0 ? <p className="dash-empty">Your submitted homes will appear here after you list one.</p> : listings.map((item) => {
              const visitCounts = listingStats?.byProperty[String(item._id)] || {};
              const status = String(item.status);
              return <article className="dash-row" key={String(item._id)}>
                <div>
                  <div className="row-title-line"><strong>{String(item.title)}</strong><StatusBadge status={status} /></div>
                  <span>{Number(item.rent).toLocaleString()} ETB / month · {visitCounts.total || 0} visits · {visitCounts.pending || 0} pending</span>
                  {Boolean(item.moderationNote) && <p className="dash-note">Note: {String(item.moderationNote)}</p>}
                </div>
                <div className="row-actions">
                  <Link className="row-action" to={`/dashboard/properties/${item._id}/edit`}>Edit</Link>
                  {['AVAILABLE', 'RENTED'].includes(status) && <button type="button" className="row-action" onClick={() => void setAvailability(String(item._id), status === 'AVAILABLE' ? 'RENTED' : 'AVAILABLE')}>{status === 'AVAILABLE' ? 'Mark rented' : 'Mark available'}</button>}
                  {status !== 'ARCHIVED' && <button type="button" className="row-action" onClick={() => void archiveProperty(String(item._id))}>Remove</button>}
                </div>
              </article>;
            })}
          </div>
        </>}
        <ProfileForm user={user} onUpdate={(updated) => setUser((current) => current ? { ...current, ...updated } : current)} />
        <div className="dashboard-list">
          <h2>{user.role === 'ADMIN' ? 'Community members' : 'Your visit requests'}</h2>
          {items.length === 0 ? <p className="dash-empty">Nothing here yet. Your activity will show up here when you’re ready.</p> : items.map((item, index) => {
            const id = String(item._id || index);
            const property = item.property as { _id?: string; title?: string; rent?: number } | undefined;
            const tenant = item.tenant as { name?: string; email?: string; phone?: string } | undefined;
            const status = String(item.status || '');
            return <article className="dash-row" key={id}>
              <div>
                <div className="row-title-line">
                  <strong>{user.role === 'ADMIN' ? String(item.name) : property?.title || 'Visit request'}</strong>
                  {user.role !== 'ADMIN' && status && <StatusBadge status={status} />}
                </div>
                <span>{user.role === 'ADMIN'
                  ? `${String(item.email)} · ${String(item.role || '')}`
                  : `${tenant?.name || ''}${property?.rent ? ` · ${Number(property.rent).toLocaleString()} ETB/mo` : ''} · ${status} · ${item.preferredAt ? new Date(String(item.preferredAt)).toLocaleString() : ''}`}</span>
                {user.role === 'LANDLORD' && (tenant?.email || tenant?.phone) && <span className="dash-submeta">{[tenant?.email, tenant?.phone].filter(Boolean).join(' · ')}</span>}
                {Boolean(item.message) && <p className="dash-note">“{String(item.message)}”</p>}
                {Boolean(item.responseNote) && <p className="dash-note">Update: {String(item.responseNote)}</p>}
              </div>
              {user.role === 'LANDLORD' && item.status === 'PENDING' && <div className="row-actions"><button type="button" onClick={() => void changeVisit(id, 'APPROVED')}>Approve</button><button type="button" onClick={() => void changeVisit(id, 'REJECTED')}>Decline</button></div>}
              {user.role === 'TENANT' && item.status === 'PENDING' && <div className="row-actions"><button type="button" onClick={() => void changeVisit(id, 'CANCELLED')}>Cancel request</button></div>}
            </article>;
          })}
        </div>
        <Link className="text-link" to="/">Explore homes <ArrowRight size={16} /></Link>
      </section>}
  </main>;
}

function PropertyForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [neighborhoods, setNeighborhoods] = useState<{ _id: string; name: string }[]>([]);
  const [existing, setExisting] = useState<Record<string, unknown> | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createdId, setCreatedId] = useState('');
  const [selectedPhotos, setSelectedPhotos] = useState(0);

  useEffect(() => {
    void api.get('/properties/neighborhoods').then(({ data }) => setNeighborhoods(data.neighborhoods)).catch((e) => setLoadError(axiosMessage(e)));
    if (id) void api.get('/properties/mine').then(({ data }) => {
      const found = data.properties.find((property: Record<string, unknown>) => property._id === id) || null;
      if (!found) setLoadError('We could not find that listing.');
      setExisting(found);
    }).catch((e) => setLoadError(axiosMessage(e)));
  }, [id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const files = new FormData(event.currentTarget).getAll('images').filter((value): value is File => value instanceof File && value.size > 0);
    let propertySaved = Boolean(createdId);
    try {
      let propertyId = createdId;
      if (!propertyId) {
        const body = { title: values.title, description: values.description, rent: Number(values.rent), houseType: values.houseType, bedrooms: Number(values.bedrooms), bathrooms: Number(values.bathrooms), neighborhood: values.neighborhood, coordinates: [Number(values.longitude), Number(values.latitude)] };
        const { data } = id ? await api.patch(`/properties/${id}`, body) : await api.post('/properties', body);
        propertyId = data.property._id;
        propertySaved = true;
        setCreatedId(propertyId);
      }
      if (files.length) {
        const uploads = new FormData();
        files.forEach((file) => uploads.append('images', file));
        await api.post(`/properties/${propertyId}/images`, uploads);
      }
      navigate('/dashboard');
    } catch (e) {
      setError(propertySaved && !id ? `Your listing was saved, but photo upload failed: ${axiosMessage(e)} You can choose the images again and submit to finish uploading.` : axiosMessage(e));
    } finally { setBusy(false); }
  }

  const neighborhood = existing?.neighborhood as { _id?: string } | string | undefined;
  const currentNeighborhood = typeof neighborhood === 'string' ? neighborhood : neighborhood?._id || '';
  const location = existing?.location as { coordinates?: number[] } | undefined;
  const currentImages = (existing?.images as string[] | undefined) || [];

  return <div className="dashboard-wrap">
    <header className="dash-header">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <Link className="text-link" to="/dashboard">← Back to dashboard</Link>
    </header>
    <main className="form-page">
      {id && !existing
        ? <div className={loadError ? 'listing-message listing-error' : 'listing-message'} role={loadError ? 'alert' : undefined}>{!loadError && <span className="spinner" />}<p>{loadError || 'Loading your listing…'}</p></div>
        : <section className="form-panel">
          <div className="eyebrow"><span className="eyebrow-line" /> LANDLORD TOOLS</div>
          <h1>{id ? 'Update your home.' : 'Tell us about your home.'}</h1>
          <p>New listings are reviewed by Betoch before they appear publicly.</p>
          {currentImages.length > 0 && <div className="managed-images"><h2>Current photos</h2>{currentImages.map((image) => <div key={image}><img src={imageUrl(image)} alt="Property listing" /><button type="button" onClick={async () => { const imageId = image.split('/').at(-1); if (id && imageId) { try { const { data } = await api.delete(`/properties/${id}/images/${imageId}`); setExisting((current) => current ? { ...current, images: data.images } : current); } catch (e) { setError(axiosMessage(e)); } } }}>Remove</button></div>)}</div>}
          <form className="auth-form listing-form" onSubmit={submit}>
            <label>Listing title<input name="title" minLength={8} maxLength={140} required placeholder="A bright two bedroom near Bole" defaultValue={String(existing?.title || '')} /></label>
            <label>About the home<textarea name="description" rows={5} minLength={20} maxLength={4000} required defaultValue={String(existing?.description || '')} /></label>
            <div className="form-columns">
              <label>Monthly rent (ETB)<input name="rent" type="number" min="1" required defaultValue={String(existing?.rent || '')} /></label>
              <label>Home type<select name="houseType" defaultValue={String(existing?.houseType || 'APARTMENT')}><option value="APARTMENT">Apartment</option><option value="HOUSE">House</option><option value="STUDIO">Studio</option><option value="VILLA">Villa</option><option value="OTHER">Other</option></select></label>
            </div>
            <div className="form-columns">
              <label>Bedrooms<input name="bedrooms" type="number" min="0" defaultValue={String(existing?.bedrooms ?? 1)} required /></label>
              <label>Bathrooms<input name="bathrooms" type="number" min="1" defaultValue={String(existing?.bathrooms ?? 1)} required /></label>
            </div>
            <label>Neighborhood<select name="neighborhood" required defaultValue={currentNeighborhood}><option value="" disabled>Select a neighborhood</option>{neighborhoods.map((n) => <option key={n._id} value={n._id}>{n.name}</option>)}</select>{neighborhoods.length === 0 && <small>Neighborhoods are being set up. Please check back soon.</small>}</label>
            <div className="form-columns">
              <label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={String(location?.coordinates?.[0] ?? '')} /></label>
              <label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={String(location?.coordinates?.[1] ?? '')} /></label>
            </div>
            <label>Add photos <span className="optional-label">(up to 8 JPG, PNG, or WebP files · 5 MB each)</span><input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setSelectedPhotos(e.currentTarget.files?.length ?? 0)} />{selectedPhotos > 0 && <small>{selectedPhotos} {selectedPhotos === 1 ? 'photo' : 'photos'} selected for upload</small>}</label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button-dark auth-submit" disabled={busy || !neighborhoods.length}>{busy ? 'Saving…' : id ? 'Save listing and upload photos' : 'Submit for review'} <ArrowRight size={16} /></button>
          </form>
        </section>}
    </main>
  </div>;
}

function ProfileForm({ user, onUpdate }: { user: { name: string; phone?: string; email?: string }; onUpdate: (profile: { name: string; phone?: string }) => void }) {
  const [message, setMessage] = useState('');
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try { const { data } = await api.patch('/auth/me', { name: values.name, phone: values.phone }); onUpdate(data.user); setMessage('Your profile has been updated.'); }
    catch (error) { setMessage(axiosMessage(error)); }
  }
  return <div className="dashboard-list"><h2>Your profile</h2><form className="profile-form" onSubmit={save}><label>Name<input name="name" defaultValue={user.name} minLength={2} maxLength={100} required /></label><label>Email<input value={user.email || ''} readOnly /></label><label>Phone<input name="phone" defaultValue={user.phone || ''} maxLength={30} /></label><button className="button button-dark">Save profile</button>{message && <span className="form-feedback" role="status">{message}</span>}</form></div>;
}

function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [reports, setReports] = useState<Record<string, Array<Record<string, unknown>>> | null>(null);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [properties, setProperties] = useState<Record<string, unknown>[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<{ _id: string; name: string }[]>([]);
  const [contacts, setContacts] = useState<Record<string, unknown>[]>([]);
  const [neighborhoodMessage, setNeighborhoodMessage] = useState('');
  const [landmarkMessage, setLandmarkMessage] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!localStorage.getItem('betoch-token')) { navigate('/login'); return; }
    void Promise.all([api.get('/admin/stats'), api.get('/admin/reports'), api.get('/admin/users'), api.get('/admin/properties'), api.get('/properties/neighborhoods'), api.get('/admin/contacts')])
      .then(([s, r, u, p, n, c]) => { setStats(s.data); setReports(r.data); setUsers(u.data.users); setProperties(p.data.properties); setNeighborhoods(n.data.neighborhoods); setContacts(c.data.contacts); })
      .catch((e) => setError(axiosMessage(e)));
  }, [revision, navigate]);

  async function moderate(id: string, status: string) {
    try { await api.patch(`/admin/properties/${id}/moderation`, { status }); setRevision((n) => n + 1); } catch (e) { setError(axiosMessage(e)); }
  }
  async function activate(id: string, isActive: boolean) {
    try { await api.patch(`/admin/users/${id}/status`, { isActive }); setRevision((n) => n + 1); } catch (e) { setError(axiosMessage(e)); }
  }
  async function updateContact(id: string, status: string) {
    try { await api.patch(`/admin/contacts/${id}/status`, { status }); setRevision((n) => n + 1); } catch (e) { setError(axiosMessage(e)); }
  }
  async function createNeighborhood(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = Object.fromEntries(new FormData(form)); setNeighborhoodMessage('');
    try { await api.post('/admin/neighborhoods', { name: values.name, city: values.city || 'Addis Ababa', ...(values.longitude && values.latitude ? { coordinates: [Number(values.longitude), Number(values.latitude)] } : {}) }); setNeighborhoodMessage('Neighborhood added. Landlords can now use it in property listings.'); form.reset(); setRevision((n) => n + 1); }
    catch (e) { setNeighborhoodMessage(axiosMessage(e)); }
  }
  async function createLandmark(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = Object.fromEntries(new FormData(form)); setLandmarkMessage('');
    try { await api.post('/admin/landmarks', { name: values.name, neighborhood: values.neighborhood, coordinates: [Number(values.longitude), Number(values.latitude)] }); setLandmarkMessage('Landmark added for distance filtering.'); form.reset(); setRevision((n) => n + 1); }
    catch (e) { setLandmarkMessage(axiosMessage(e)); }
  }

  return <main className="dashboard-wrap">
    <header className="dash-header">
      <Link className="brand" to="/"><span className="brand-mark">b.</span><span>betoch</span></Link>
      <Link className="text-link" to="/dashboard">Dashboard</Link>
    </header>
    <section className="dashboard-content">
      <div className="eyebrow"><span className="eyebrow-line" /> ADMINISTRATION</div>
      <h1>Betoch at a glance.</h1>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="stats-grid">{Object.entries(stats).map(([label, value]) => <div className="stat-card" key={label}><strong>{value}</strong><span>{label.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</span></div>)}</div>
      <AdminReports reports={reports} />
      <div className="dashboard-list">
        <h2>Neighborhood setup</h2>
        <form className="profile-form" onSubmit={createNeighborhood}><label>Name<input name="name" required minLength={2} maxLength={100} /></label><label>City<input name="city" defaultValue="Addis Ababa" /></label><label>Longitude <span className="optional-label">(optional)</span><input name="longitude" type="number" min="-180" max="180" step="any" /></label><label>Latitude <span className="optional-label">(optional)</span><input name="latitude" type="number" min="-90" max="90" step="any" /></label><button className="button button-dark">Add neighborhood</button>{neighborhoodMessage && <span className="form-feedback" role="status">{neighborhoodMessage}</span>}</form>
        <h2>Landmarks for distance search</h2>
        <form className="profile-form" onSubmit={createLandmark}><label>Landmark name<input name="name" required minLength={2} maxLength={120} /></label><label>Neighborhood<select name="neighborhood" required defaultValue=""><option value="" disabled>Select a neighborhood</option>{neighborhoods.map((n) => <option key={n._id} value={n._id}>{n.name}</option>)}</select></label><label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" required /></label><label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" required /></label><button className="button button-dark" disabled={!neighborhoods.length}>Add landmark</button>{landmarkMessage && <span className="form-feedback" role="status">{landmarkMessage}</span>}</form>
      </div>
      <div className="dashboard-list">
        <h2>Listings to review</h2>
        {properties.length === 0 ? <p className="dash-empty">No listings are waiting for review.</p> : properties.map((p) => {
          const neighborhood = p.neighborhood as { name?: string } | undefined;
          return <article className="dash-row" key={String(p._id)}>
            <div>
              <div className="row-title-line"><strong>{String(p.title)}</strong><StatusBadge status={String(p.status)} /></div>
              <span>{String((p.landlord as { email?: string })?.email || '')}{neighborhood?.name ? ` · ${neighborhood.name}` : ''}{p.rent ? ` · ${Number(p.rent).toLocaleString()} ETB / month` : ''}</span>
            </div>
            <div className="row-actions"><button type="button" onClick={() => void moderate(String(p._id), 'AVAILABLE')}>Approve</button><button type="button" onClick={() => void moderate(String(p._id), 'REJECTED')}>Reject</button></div>
          </article>;
        })}
      </div>
      <ContactInbox contacts={contacts} onUpdate={updateContact} />
      <div className="dashboard-list">
        <h2>Accounts</h2>
        {users.map((user) => <article className="dash-row" key={String(user._id)}><div><div className="row-title-line"><strong>{String(user.name)} · {String(user.role)}</strong><span className={`status-badge ${user.isActive ? 'status-positive' : 'status-muted'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></div><span>{String(user.email)}</span></div><button type="button" className="row-action" onClick={() => void activate(String(user._id), !user.isActive)}>{user.isActive ? 'Deactivate' : 'Activate'}</button></article>)}
      </div>
    </section>
  </main>;
}
