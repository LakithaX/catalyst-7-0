import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, Users, ShoppingBag, Package, Handshake, ArrowUpRight, ArrowRight, Search, RefreshCw, LogOut, ShieldCheck, Check, ChevronRight, Sparkles, Menu, X } from 'lucide-react';
import { useSession } from '../components/EmailSignIn';
import { supabase, errorMessage } from '../lib/supabase';
import { requestAcceptanceEmail } from '../lib/acceptance-email';
import './admin.css';
import './admin-interactions.css';
import './admin-typography.css';
import AdminMerch from '../components/AdminMerch';
import AdminDelegateDetails from '../components/AdminDelegateDetails';
import AdminOrderDetails from '../components/AdminOrderDetails';
import AdminOrderExport from '../components/AdminOrderExport';
import { itemText, type ExportItem } from '../lib/order-export';
import AdminLogin from '../components/AdminLogin';
import AdminPartnerships from '../components/AdminPartnerships';
import AdminSheetSync from '../components/AdminSheetSync';
import AdminRegistrationEmails from '../components/AdminRegistrationEmails';
import AdminRegistrationSettings from '../components/AdminRegistrationSettings';
import AdminStatusChart from '../components/AdminStatusChart';
import AdminFrontOfficeChart, { OfficeToggle } from '../components/AdminFrontOfficeChart';
import { BACK_OFFICES, FRONT_OFFICES, backOfficeCode, frontOfficeCode, type OfficeKind } from '../lib/front-office';

type Registration = { id: string; full_name: string; personal_email: string; university: string; programme: string | null; function: string | null; reference: string; status: string; created_at: string; checked_in_at: string | null; registration_acceptance_emails: { status: string; sent_at: string | null } | null };
type RawRegistration = Omit<Registration, 'registration_acceptance_emails'> & { registration_acceptance_emails: Registration['registration_acceptance_emails'] | NonNullable<Registration['registration_acceptance_emails']>[] };
function normalizeRegistration(row: RawRegistration): Registration {
  return { ...row, registration_acceptance_emails: Array.isArray(row.registration_acceptance_emails) ? row.registration_acceptance_emails[0] || null : row.registration_acceptance_emails };
}
type OrderItem = ExportItem & { id: string };
const ORDER_COLUMNS = '*,registrations(full_name,personal_email,phone),order_items(id,product_name,variant_label,size,color,quantity)';
type Order = { id: string; registration_id: string | null; customer_name?: string; customer_email?: string; customer_phone?: string; delegate_reference?: string | null; registrations: {full_name:string;personal_email:string;phone?:string|null}|null; order_items?: OrderItem[] | null; reference: string; status: string; payment_status: string; total_minor: number; created_at: string };
type Variant = { id: string; sku: string; size: string; price_minor: number };
type Summary = { registrations: number; checked_in: number; orders: number; collected: number; paid_minor: number; pending_registrations: number; awaiting_collection: number; registrations_by_status: Record<string,number> };
const money = (n: number) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', maximumFractionDigits: 0 }).format(n / 100);
const tabs = [{ name: 'Overview', icon: LayoutDashboard }, { name: 'Registrations', icon: Users }, { name: 'Orders', icon: ShoppingBag }, { name: 'Merchandise', icon: Package }, { name: 'Partnerships', icon: Handshake }, { name: 'Google Sheets', icon: RefreshCw }];
export default function AdminPage() {
  const { session, loading } = useSession();
  const currentUser = useRef(session?.user.id);
  currentUser.current = session?.user.id;
  const [selectedDelegate,setSelectedDelegate] = useState<string|null>(null);
  const [selectedOrder,setSelectedOrder] = useState<string|null>(null);
  const [tab, setTab] = useState('Overview');
  const [panelRefresh, setPanelRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [officeFilter, setOfficeFilter] = useState('all');
  const [officeKind, setOfficeKind] = useState<OfficeKind>('front');
  const officeOptions = officeKind === 'front' ? FRONT_OFFICES : BACK_OFFICES;
  function changeOfficeKind(kind: OfficeKind) { setOfficeKind(kind); setOfficeFilter('all'); }
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [summary, setSummary] = useState<Summary>({ registrations: 0, checked_in: 0, orders: 0, collected: 0, paid_minor: 0, pending_registrations: 0, awaiting_collection: 0, registrations_by_status: {} });
  const [authorized, setAuthorized] = useState(false);
  const [adminRole, setAdminRole] = useState<'admin' | 'viewer' | null>(null);
  const canEdit = authorized && adminRole === 'admin';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  async function signOut() {
    if (!supabase || signingOut) return;
    setSigningOut(true); setError('');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAuthorized(false); setAdminRole(null); setSelectedDelegate(null);
      setRegistrations([]); setOrders([]); setVariants([]); setNotice('');
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSigningOut(false); }
  }
  const mutationInFlight = useRef(false);
  const [mobileNav, setMobileNav] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const navigationPanel = useRef<HTMLElement>(null);
  function closeMobileNav() {
    setMobileNav(false);
    mobileMenuButton.current?.focus();
  }
  useEffect(() => {
    if (!mobileNav) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    navigationPanel.current?.querySelector<HTMLButtonElement>('.admin-nav-close')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobileNav();
      if (event.key === 'Tab') {
        const controls = navigationPanel.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)');
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    const onResize = () => { if (window.innerWidth > 760) setMobileNav(false); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [mobileNav]);
  async function load() {
    if (!supabase || !session) return;
    const userId=session.user.id;
    setBusy(true); setError('');
    try {
      const membership = await supabase.from('admin_memberships').select('role,is_active').eq('user_id', session.user.id).maybeSingle();
      if (membership.error) throw membership.error;
      if (!membership.data?.is_active || !['admin', 'viewer'].includes(membership.data.role)) throw new Error('This account does not have active Catalyst admin panel access.');
      const [s, r, o, v] = await Promise.all([supabase.rpc('admin_summary'), supabase.from('registrations').select('id,full_name,personal_email,university,programme,function,reference,status,created_at,checked_in_at,registration_acceptance_emails(status,sent_at)').order('created_at', { ascending: false }).order('id',{ascending:false}).range(0,199), supabase.from('orders').select(ORDER_COLUMNS).order('created_at', { ascending: false }).order('id',{ascending:false}).range(0,199), supabase.from('product_variants').select('*').order('sku')]);
      for (const result of [s, r, o, v]) if (result.error) throw result.error;
      if(s.data.schema_version!==7)throw new Error('The admin setup needs a database update. Apply the Supabase UI integration upgrade before continuing.');
      if(currentUser.current!==userId)return;
      setAdminRole(membership.data.role as 'admin' | 'viewer'); setSummary(s.data); setRegistrations((r.data || []).map(normalizeRegistration)); setOrders(o.data || []); setVariants(v.data || []); setAuthorized(true);
    } catch (e) { if(currentUser.current===userId){setAuthorized(false);setAdminRole(null);setError(errorMessage(e));} }
    finally { if(currentUser.current===userId)setBusy(false); }
  }
  useEffect(() => { setAuthorized(false); setAdminRole(null); setSelectedDelegate(null); setSelectedOrder(null); setNotice(''); setRegistrations([]); setOrders([]); setVariants([]); if (session) void load(); }, [session]);
  async function loadMore(kind: 'registrations'|'orders') {
    if(!supabase || !session || busy)return;
    const userId=session.user.id;
    setBusy(true);setError('');
    try {
      const count=kind==='registrations'?registrations.length:orders.length;
      const query=kind==='registrations'
        ?supabase.from('registrations').select('id,full_name,personal_email,university,programme,function,reference,status,created_at,checked_in_at,registration_acceptance_emails(status,sent_at)')
        :supabase.from('orders').select(ORDER_COLUMNS);
      const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(count,count+199);
      if(error)throw error;
      if(currentUser.current!==userId)return;
      if(kind==='registrations')setRegistrations(previous=>[...previous,...(data as RawRegistration[]).map(normalizeRegistration)]);
      else setOrders(previous=>[...previous,...(data as unknown as Order[])]);
    }catch(e){if(currentUser.current===userId)setError(errorMessage(e));}
    finally{if(currentUser.current===userId)setBusy(false);}
  }
  function navigate(name: string, nextFilter = 'all') { setTab(name); setSearch(''); setFilter(nextFilter); setOfficeFilter('all'); setNotice(''); if (mobileNav) closeMobileNav(); }
  async function mutate(rpc: string, args: Record<string, unknown>) {
    if (!supabase || !canEdit || mutationInFlight.current) return;
    const userId = session?.user.id;
    mutationInFlight.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const { error } = await supabase.rpc(rpc, args);
      if (error) throw error;
      if (currentUser.current !== userId) return;
      let message = 'Changes saved.';
      if (currentUser.current !== userId) return;
      await load();
      if (currentUser.current === userId) setNotice(message);
    } catch (e) {
      if (currentUser.current === userId) setError(errorMessage(e));
    } finally {
      mutationInFlight.current = false;
      if (currentUser.current === userId) setBusy(false);
    }
  }
  async function retryAcceptanceEmail(id: string) {
    if (!canEdit || mutationInFlight.current) return;
    const userId = session?.user.id;
    mutationInFlight.current = true;
    setBusy(true); setNotice(''); setError('');
    try {
      const message = await requestAcceptanceEmail(id);
      if (currentUser.current !== userId) return;
      await load();
      if (currentUser.current === userId) setNotice(message);
    } finally {
      mutationInFlight.current = false;
      if (currentUser.current === userId) setBusy(false);
    }
  }
  const visibleRegistrations = registrations.filter(r => `${r.full_name} ${r.reference} ${r.personal_email} ${r.university}`.toLowerCase().includes(search.trim().toLowerCase()) && (filter === 'all' || r.status === filter) && (officeFilter === 'all' || (officeKind === 'front' ? frontOfficeCode(r.programme) : backOfficeCode(r.function)) === officeFilter));
  const visibleOrders = orders.filter(o => `${o.reference} ${o.customer_name || o.registrations?.full_name || ''} ${o.customer_email || o.registrations?.personal_email || ''} ${o.customer_phone || o.registrations?.phone || ''} ${(o.order_items || []).map(itemText).join(' ')} ${o.delegate_reference || ''} ${o.status} ${o.payment_status}`.toLowerCase().includes(search.trim().toLowerCase()) && (filter === 'all' || o.status === filter));
  if (!supabase) return <div className="admin-root admin-gate"><div className="admin-login"><h1>Admin sign-in unavailable</h1><p role="alert">Supabase is not configured for this build. Contact the site administrator.</p><Link to="/">Back to Catalyst</Link></div></div>;
  if (loading) return <div className="admin-root admin-gate"><p role="status">Checking your session…</p></div>;
  if (!session || !authorized) return <><AdminLogin signedIn={Boolean(session)} busy={busy || loading} error={error} onRetry={() => void load()} onSignOut={() => void signOut()} /></>;
  return <><div className="admin-root"><div className="admin-shell">
    {mobileNav && <button className="admin-nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
    <aside ref={navigationPanel} id="admin-navigation" aria-label="Control room navigation" className={`admin-sidebar ${mobileNav ? 'is-open' : ''}`}><button className="admin-nav-close" aria-label="Close navigation" onClick={closeMobileNav}><X size={20}/></button><Link to="/" className="admin-brand" aria-label="Catalyst home"><img className="admin-logo" src="/assets/catalyst_7_logo.png" alt="Catalyst 7.0" /></Link><div className="admin-nav">{tabs.map(({ name, icon: Icon }) => <button key={name} title={name} aria-label={name} aria-current={tab === name ? 'page' : undefined} className={tab === name ? 'active' : ''} onClick={() => navigate(name)}><Icon size={21} /><span>{name}</span></button>)}</div><div className="admin-sidebar-bottom"><ShieldCheck size={22} /><span>{canEdit ? 'Administrator' : 'Viewer'}</span><button aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={() => void signOut()}><LogOut size={20} /></button></div></aside>
    <main className="admin-main"><header className="admin-header"><div className="admin-title-group"><button ref={mobileMenuButton} className="admin-mobile-menu" aria-label="Toggle navigation" aria-expanded={mobileNav} aria-controls="admin-navigation" onClick={() => setMobileNav(!mobileNav)}><Menu /></button><div><p className="admin-eyebrow">CATALYST 7.0 <span>/ CONTROL ROOM</span></p><h1>{tab}</h1></div></div><div className="admin-header-actions"><button className="admin-logout-button" disabled={signingOut} onClick={() => void signOut()}><LogOut size={16}/><span>{signingOut ? 'Logging out…' : 'Log out'}</span></button><span className="admin-connection"><i />Connected</span><button className="admin-icon-button" title="Refresh data" aria-label="Refresh data" disabled={busy} onClick={() => { setPanelRefresh(value => value + 1); void load(); }}><RefreshCw size={18} className={busy ? 'admin-spin' : ''} /></button><div className="admin-avatar" title={`${session.user.email || 'Signed-in account'} · ${canEdit ? 'Administrator' : 'Viewer'}`} aria-label={canEdit ? 'Administrator account' : 'Viewer account'}>{session.user.email?.charAt(0).toUpperCase() || 'A'}</div></div></header>

      {!canEdit && <p className="admin-merch-message" role="status">View-only access. You can browse records and files, but cannot make changes.</p>}
      {error && <div className="admin-error" role="alert">{error}<button aria-label="Dismiss message" onClick={() => setError('')}>×</button></div>}
      {notice && <p className="admin-merch-message" role="status">{notice}</p>}
      <div key={`${tab}-${panelRefresh}`} className="admin-tab-content" aria-busy={busy}>
      {tab === 'Overview' ? <>
      <div className="admin-welcome"><div><h2>A little planning. A big impact<span>✦</span></h2><p>Here’s how your Catalyst experience is coming together.</p></div><span className="admin-season">THE NEXT CHAPTER ↗</span></div>
      <div className="admin-overview-grid"><section className="admin-hero-card"><div className="admin-card-heading"><span>Delegate overview</span><span className="admin-pill">All time <ChevronRight size={13} /></span></div><div className="admin-hero-number">{summary.registrations}<span>registered delegates</span></div><AdminStatusChart counts={summary.registrations_by_status} total={summary.registrations} onSelect={status => navigate('Registrations', status)} /><div className="admin-hero-footer"><div><small>Checked in</small><strong>{summary.checked_in}<span> delegates</span></strong></div><div><small>Check-in rate</small><strong>{summary.registrations ? Math.round(summary.checked_in / summary.registrations * 100) : 0}<span>%</span></strong></div><button aria-label="View registrations" onClick={() => navigate('Registrations')}><ArrowUpRight size={24}/></button></div></section>
      <div className="admin-highlight-stack"><button className="admin-quick-card" onClick={() => navigate('Registrations')}><span className="admin-feature-icon"><Users size={28}/></span><div><small>THE PEOPLE MAKE IT</small><strong>Manage delegates</strong></div><ArrowUpRight size={20}/></button><section className="admin-revenue-card"><div className="admin-card-heading"><ShoppingBag size={22}/><span className="admin-pill">Merchandise</span></div><small>Verified payments</small><strong>{money(summary.paid_minor)}</strong><div><span>{summary.orders} orders placed</span><button aria-label="View orders" onClick={() => navigate('Orders')}><ArrowRight size={20}/></button></div></section></div></div>
      <div className="admin-stat-grid">{[{ label: 'Registrations to review', value: summary.pending_registrations, sub: 'Give every delegate a warm welcome.', icon: Users, page: 'Registrations', status: 'pending', color: 'purple' }, { label: 'Awaiting collection', value: summary.awaiting_collection, sub: 'A little Catalyst to take home.', icon: ShoppingBag, page: 'Orders', color: 'pink' }, { label: 'Pre-order variants', value: variants.length, sub: 'Manage your merchandise collection.', icon: Package, page: 'Merchandise', color: 'green' }].map(({ label, value, sub, icon: Icon, page, color, status }) => <button className="admin-stat-card" key={label} onClick={() => navigate(page, status)}><span className={`admin-stat-icon ${color}`}><Icon size={21}/></span><ArrowUpRight className="admin-stat-arrow" size={18}/><strong>{value}</strong><h3>{label}</h3><p>{sub}</p></button>)}</div>
      <AdminFrontOfficeChart kind={officeKind} onKindChange={changeOfficeKind} onSelect={code => { navigate('Registrations'); setOfficeFilter(code); }} />
      </> : null}
      {tab === 'Registrations' && <AdminRegistrationSettings readOnly={!canEdit} />}
      {tab === 'Registrations' && <AdminRegistrationEmails readOnly={!canEdit} refreshKey={registrations} onChanged={() => void load()} />}
      {(tab === 'Overview' || tab === 'Registrations') && <section className="admin-table-card"><div className="admin-section-heading"><div><h2>{tab === 'Overview' ? 'Latest registrations' : 'Delegate directory'}</h2><p>{tab === 'Overview' ? 'The newest faces in our next chapter.' : 'Review registrations and welcome your delegates.'}</p></div>{tab === 'Overview' ? <button className="admin-text-button" onClick={() => navigate('Registrations')}>View all <ArrowRight size={16}/></button> : <select aria-label="Filter registrations" value={filter} onChange={e => setFilter(e.target.value)}>{['all','pending','approved','rejected','cancelled'].map(s => <option key={s}>{s}</option>)}</select>}</div>{tab !== 'Overview' && <><OfficeToggle kind={officeKind} onChange={changeOfficeKind} /><label className="admin-front-office-filter">{officeKind === 'front' ? 'Front office' : 'Back office'}<select aria-label={`Filter registrations by ${officeKind} office`} value={officeFilter} onChange={event => setOfficeFilter(event.target.value)}><option value="all">All {officeKind} offices</option>{officeOptions.map(office => <option key={office.code} value={office.code}>{office.code} — {office.name}</option>)}<option value="other">Other / unspecified</option></select></label><SearchBox value={search} onChange={setSearch}/></>}<div className="admin-table-scroll" role="region" aria-label="Scrollable records" tabIndex={0}><table><thead><tr><th>Delegate</th><th>Reference</th><th>Status</th>{tab !== 'Overview' && canEdit && <th>Actions</th>}</tr></thead><tbody>{(tab === 'Overview' ? visibleRegistrations.slice(0,4) : visibleRegistrations).map((r,i) => <tr key={r.id}><td><div className="admin-person"><span className={`admin-person-avatar tone-${i%3}`}>{r.full_name.split(' ').map(n => n[0]).slice(0,2).join('')}</span><div><button className="admin-delegate-link" onClick={()=>setSelectedDelegate(r.id)}>{r.full_name}</button><small>{tab === 'Overview' ? 'Catalyst 7.0 delegate' : r.personal_email}</small></div></div></td><td className="admin-reference">{r.reference}</td><td><span className={`admin-status ${r.status}`}>{r.status}</span>{r.checked_in_at && <small>Checked in</small>}{r.registration_acceptance_emails && <small className="admin-email-status">{({sent:'Interest acknowledgement sent',pending:'Interest acknowledgement pending',failed:'Interest acknowledgement failed',sending:'Email sending / verify status',uncertain:'Email delivery needs checking'} as Record<string,string>)[r.registration_acceptance_emails.status]}</small>}</td>{tab !== 'Overview' && canEdit && <td><div className="admin-row-actions">{r.registration_acceptance_emails && <button className="admin-email-send" disabled={busy || !['pending','approved'].includes(r.status) || !['pending','failed'].includes(r.registration_acceptance_emails.status)} onClick={() => void retryAcceptanceEmail(r.id)}>{({ sent: 'Acknowledgement sent', sending: 'Sending…', uncertain: 'Check delivery', failed: 'Retry email' } as Record<string, string>)[r.registration_acceptance_emails.status] || 'Send acknowledgement'}</button>}{r.status === 'pending' && <><button disabled={busy} onClick={() => void mutate('admin_registration', { p_id:r.id,p_status:'approved' })}>Approve</button><button disabled={busy} onClick={() => void mutate('admin_registration', { p_id:r.id,p_status:'rejected' })}>Reject</button></>}{r.status === 'approved' && !r.checked_in_at && <button disabled={busy} onClick={() => void mutate('admin_registration', { p_id:r.id,p_status:'approved',p_check_in:true })}><Check size={13}/> Check in</button>}</div></td>}</tr>)}</tbody></table>{!visibleRegistrations.length && <p className="admin-empty">No registrations found.</p>}</div></section>}
      {tab === 'Registrations' && <div className="admin-record-pagination"><span>Showing { registrations.length } of {summary.registrations}. Search filters the loaded records.</span>{ registrations.length < summary.registrations && <button disabled={busy} onClick={()=>void loadMore('registrations')}>{busy?'Loading…':'Load more records'}</button>}</div>}
      {tab === 'Orders' && <AdminOrderExport />}
      {tab === 'Orders' && <section className="admin-table-card"><div className="admin-section-heading"><div><h2>Merchandise orders</h2><p>From the first reservation to the final handover.</p></div><select aria-label="Filter orders" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','reserved','ready_for_pickup','collected','cancelled'].map(s=><option key={s}>{s}</option>)}</select></div><SearchBox value={search} onChange={setSearch}/><div className="admin-table-scroll" role="region" aria-label="Scrollable records" tabIndex={0}><table><thead><tr><th>Buyer</th><th>Items</th><th>Reference</th><th>Total</th><th>Payment</th><th>Status</th>{canEdit && <th>Next action</th>}</tr></thead><tbody>{visibleOrders.map(o=>{ const buyerName = o.customer_name || o.registrations?.full_name || 'Guest buyer'; const buyerEmail = o.customer_email || o.registrations?.personal_email || ''; const buyerPhone = o.customer_phone || o.registrations?.phone || ''; return <tr key={o.id}><td><button className="admin-delegate-link" onClick={()=>setSelectedOrder(o.id)}>{buyerName}</button>{buyerEmail && <small style={{display:'block',color:'#736B63'}}>{buyerEmail}</small>}{buyerPhone && <small style={{display:'block',color:'#736B63'}}>{buyerPhone}</small>}</td><td style={{minWidth:200,whiteSpace:'normal'}}>{(o.order_items || []).map(item=><div key={item.id}>{itemText(item)}</div>)}</td><td className="admin-reference"><button onClick={()=>setSelectedOrder(o.id)}>{o.reference}</button></td><td>{money(o.total_minor)}</td><td><span className={`admin-status ${o.payment_status === 'paid' ? 'approved' : 'pending'}`}>{o.payment_status}</span></td><td>{o.status === 'reserved' ? 'Pre-ordered' : o.status.replaceAll('_',' ')}</td>{canEdit && <td><div className="admin-row-actions">{o.payment_status === 'unpaid' && o.status !== 'cancelled' && <button disabled={busy} onClick={()=>setSelectedOrder(o.id)}>Review payment</button>}{o.status === 'reserved' && <button disabled={busy} onClick={()=>void mutate('admin_order',{p_id:o.id,p_status:'ready_for_pickup'})}>Mark ready</button>}{o.status === 'ready_for_pickup' && o.payment_status === 'paid' && <button disabled={busy} onClick={()=>void mutate('admin_order',{p_id:o.id,p_status:'collected'})}>Mark collected</button>}</div></td>}</tr>; })}</tbody></table>{!visibleOrders.length && <p className="admin-empty">No orders found.</p>}</div></section>}
      {tab === 'Orders' && <div className="admin-record-pagination"><span>Showing { orders.length } of {summary.orders}. Search filters the loaded records.</span>{ orders.length < summary.orders && <button disabled={busy} onClick={()=>void loadMore('orders')}>{busy?'Loading…':'Load more records'}</button>}</div>}
      {tab === 'Merchandise' && <AdminMerch readOnly={!canEdit} onChanged={() => void load()} />}
      {tab === 'Partnerships' && <AdminPartnerships readOnly={!canEdit} />}
      {tab === 'Google Sheets' && <AdminSheetSync readOnly={!canEdit} />}
      </div>
      <footer className="admin-footer" aria-label="Control room footer">
        <div className="admin-footer-logos">
          <Link to="/" aria-label="Catalyst home"><img src="/assets/catalyst_7_logo.png" alt="Catalyst 7.0" /></Link>
          <img src="/assets/aiesec-logo-blue.png" alt="AIESEC" />
          <img src="/assets/aiesec-sliit-blue.png" alt="AIESEC in SLIIT" />
        </div>
        <div className="admin-footer-meta"><span>© {new Date().getFullYear()} AIESEC in SLIIT <b>✦</b> Catalyst 7.0</span><span><ShieldCheck size={14}/> Confidential · Authorized team access</span></div>
      </footer>
    </main>
    <aside className="admin-right-rail"><div className="admin-rail-heading"><h2>Event pulse</h2><span className="admin-live-dot"/></div><p className="admin-eyebrow">A LITTLE BIG PICTURE</p><div className="admin-ring" style={{'--admin-ring-progress': `${summary.registrations ? summary.checked_in/summary.registrations*100 : 0}%`} as React.CSSProperties}><div><strong>{summary.registrations ? Math.round(summary.checked_in/summary.registrations*100) : 0}%</strong><span>checked in</span></div></div><h3>Bring everyone together.</h3><p>Every check-in is the beginning of another connection.</p><div className="admin-rail-metrics">
      <button className="admin-rail-metric registrations" onClick={() => navigate('Registrations')} aria-label={`${summary.registrations} registrations. View registrations`}>
        <span className="admin-count-circle"><Users size={17} aria-hidden="true"/><strong>{summary.registrations.toLocaleString()}</strong></span>
        <span>Registrations</span>
      </button>
      <button className="admin-rail-metric orders" onClick={() => navigate('Orders')} aria-label={`${summary.orders} merchandise orders. View orders`}>
        <span className="admin-count-circle"><ShoppingBag size={17} aria-hidden="true"/><strong>{summary.orders.toLocaleString()}</strong></span>
        <span>Merch orders</span>
      </button>
    </div><div className="admin-rail-count"><span>On the ground</span><strong>{summary.checked_in}</strong></div><div className="admin-rail-divider"/><h2>Quick access</h2>{tabs.slice(1).map(({name,icon:Icon})=><button className="admin-rail-link" key={name} onClick={()=>navigate(name)}><span><Icon size={17}/>{name}</span><ChevronRight size={15}/></button>)}<div className="admin-rail-note"><Sparkles size={24}/><h3>Small details.<br/>Unforgettable moments.</h3><p>Your backstage pass to a smoother Catalyst.</p><Link to="/">Visit the event site <ArrowUpRight size={15}/></Link></div></aside>
  </div></div>{selectedDelegate&&<AdminDelegateDetails readOnly={!canEdit} key={selectedDelegate} id={selectedDelegate} onClose={()=>setSelectedDelegate(null)} onChanged={()=>void load()}/>}{selectedOrder&&<AdminOrderDetails readOnly={!canEdit} key={selectedOrder} orderId={selectedOrder} onOpenDelegate={rid=>setSelectedDelegate(rid)} onClose={()=>setSelectedOrder(null)} onChanged={()=>void load()}/>}</>;
}
function SearchBox({ value, onChange }: { value: string; onChange: (s: string) => void }) { return <label className="admin-search"><Search size={17}/><input aria-label="Search records" placeholder="Search by name, reference or keyword…" value={value} onChange={e=>onChange(e.target.value)}/></label>; }
