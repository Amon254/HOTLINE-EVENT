import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard, BarChart3, CreditCard, Building2, Users as UsersIcon, CalendarCheck, MessageSquare, Star, Tags, Crown, History, Settings as Cog,
  Search, Bell, Sun, Moon, MonitorSmartphone, Menu, PanelLeftClose, PanelLeftOpen, ExternalLink, X, ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/client';
import { Overview, Analytics } from './admin/Overview';
import UsersPage from './admin/Users';
import { Payments, Plans } from './admin/Money';
import { Venues, Reservations, Reviews, Categories } from './admin/Content';
import { Messages, Logs, Settings } from './admin/System';
import { initials } from './admin/ui';
import './admin/admin.css';

const NAV = [
  ['Pilotage', [['overview', "Vue d'ensemble", LayoutDashboard], ['analytics', 'Statistiques', BarChart3]]],
  ['Gestion', [['payments', 'Paiements', CreditCard, 'pay'], ['venues', 'Lieux', Building2, 'ven'], ['users', 'Utilisateurs', UsersIcon], ['reservations', 'Réservations', CalendarCheck], ['messages', 'Conversations', MessageSquare]]],
  ['Contenu', [['reviews', 'Avis', Star], ['categories', 'Catégories', Tags]]],
  ['Plateforme', [['plans', 'Plans et tarifs', Crown], ['logs', "Journal d'activité", History], ['settings', 'Paramètres', Cog]]],
];
const TITLES = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([id, label]) => [id, label])));

const readLS = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } };
const tabFromHash = () => { const t = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0]; return TITLES[t] ? t : 'overview'; };

export default function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState(tabFromHash);
  const [jump, setJump] = useState({});                 // {q, f, k} : filtre appliqué par un raccourci
  const [stats, setStats] = useState(null);
  const [mode, setMode] = useState(() => readLS('adm_theme', 'auto'));
  const [sysDark, setSysDark] = useState(() => !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
  const [collapsed, setCollapsed] = useState(() => readLS('adm_collapsed', '0') === '1');
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const theme = mode === 'auto' ? (sysDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    if (!user || (!user.is_staff && user.role !== 'admin')) navigate('/');
  }, [user, navigate]);

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = (e) => setSysDark(e.matches);
    mq.addEventListener ? mq.addEventListener('change', h) : mq.addListener(h);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', h) : mq.removeListener(h); };
  }, []);

  useEffect(() => { const h = () => setTab(tabFromHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);

  const setTheme = (m) => { setMode(m); writeLS('adm_theme', m); };
  const loadStats = useCallback(() => apiClient.get('/admin-panel/stats/').then((r) => setStats(r.data)).catch(() => {}), []);
  useEffect(() => { loadStats(); const t = setInterval(loadStats, 60000); return () => clearInterval(t); }, [loadStats]);

  const go = useCallback((t, f, q) => {
    setJump({ f: f || '', q: q || '', k: Date.now() });
    window.location.hash = `/${t}`; setTab(t); setDrawer(false); setBell(false);
    window.scrollTo?.({ top: 0 });
  }, []);

  const badges = { pay: stats?.subscriptions.pending_payments, ven: stats?.venues.pending };
  const todo = stats ? [
    [stats.subscriptions.pending_payments, 'paiement(s) à valider', 'payments', 'pending'],
    [stats.venues.pending, 'lieu(x) à approuver', 'venues', 'pending'],
    [stats.reservations.pending, 'réservation(s) en attente', 'reservations', 'pending'],
  ].filter((t) => t[0] > 0) : [];
  const alerts = todo.reduce((a, t) => a + t[0], 0);

  const toggleCollapse = () => { const v = !collapsed; setCollapsed(v); writeLS('adm_collapsed', v ? '1' : '0'); };
  const mkey = `${tab}-${jump.k || 0}`;
  const page = useMemo(() => {
    const p = { jump, onChanged: loadStats, me: user };
    switch (tab) {
      case 'analytics': return <Analytics />;
      case 'payments': return <Payments {...p} />;
      case 'venues': return <Venues {...p} />;
      case 'users': return <UsersPage {...p} />;
      case 'reservations': return <Reservations {...p} />;
      case 'messages': return <Messages {...p} />;
      case 'reviews': return <Reviews />;
      case 'categories': return <Categories onChanged={loadStats} />;
      case 'plans': return <Plans />;
      case 'logs': return <Logs />;
      case 'settings': return <Settings theme={mode} setTheme={setTheme} me={user} />;
      default: return <Overview stats={stats} onRefresh={loadStats} go={go} me={user} />;
    }
  // eslint-disable-next-line
  }, [tab, jump, stats, mode, user, loadStats, go]);

  if (!user) return null;
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;

  return (
    <div className={`adm ${collapsed ? 'adm-collapsed' : ''} ${drawer ? 'adm-drawer' : ''}`} data-theme={theme}>
      <div className="adm-scrim" onClick={() => setDrawer(false)} />
      <aside className="adm-side" aria-label="Navigation d'administration">
        <div className="adm-brand">
          <div className="adm-logo">EP</div>
          <div><b>Event Pro</b><small>Administration</small></div>
        </div>
        <nav className="adm-nav">
          {NAV.map(([group, items]) => (
            <div key={group}>
              <div className="adm-nav-group">{group}</div>
              {items.map(([id, label, Icon, b]) => (
                <button key={id} className="adm-nav-item" aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)} title={label}>
                  <Icon size={18} /><span className="adm-nav-text">{label}</span>
                  {badges[b] > 0 && <span className="adm-badge-n">{badges[b]}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-side-foot">
          <span className="adm-avatar">{initials(full)}</span>
          <div className="adm-side-foot-text"><b>{full}</b><small>Administrateur</small></div>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-top">
          <button className="adm-icon-btn adm-menu-btn" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu"><Menu size={18} /></button>
          <button className="adm-icon-btn adm-collapse-btn" onClick={toggleCollapse} aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
          <div className="adm-crumb">Administration <ChevronRight size={12} style={{ verticalAlign: -2 }} /> <b>{TITLES[tab]}</b></div>
          <GlobalSearch go={go} />
          <div className="adm-top-spacer" />
          <div className="adm-seg" role="group" aria-label="Thème">
            {[['light', 'Clair', Sun], ['dark', 'Sombre', Moon], ['auto', 'Auto', MonitorSmartphone]].map(([k, l, I]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setTheme(k)} title={`Thème ${l.toLowerCase()}`}><I size={14} /><span className="adm-seg-t">{l}</span></button>))}
          </div>
          <button className="adm-icon-btn adm-theme-cycle" aria-label="Changer de thème" onClick={() => setTheme(mode === 'light' ? 'dark' : mode === 'dark' ? 'auto' : 'light')}>
            {mode === 'light' ? <Sun size={17} /> : mode === 'dark' ? <Moon size={17} /> : <MonitorSmartphone size={17} />}</button>
          <div style={{ position: 'relative' }}>
            <button className="adm-icon-btn" onClick={() => setBell(!bell)} aria-label={`Notifications${alerts ? ` (${alerts})` : ''}`}><Bell size={17} />{alerts > 0 && <span className="adm-dot" />}</button>
            {bell && (
              <div className="adm-pop adm-pop-w" role="dialog" aria-label="Notifications">
                <div className="adm-pop-head">À traiter <button className="adm-btn sm ghost" onClick={() => setBell(false)} aria-label="Fermer"><X size={14} /></button></div>
                {todo.length ? todo.map(([n, label, t, f]) => (
                  <button key={t} className="adm-pop-row" onClick={() => go(t, f)}><b className="adm-num" style={{ fontSize: 18, minWidth: 26 }}>{n}</b><span style={{ flex: 1 }}>{label}</span><ChevronRight size={15} className="adm-faint" /></button>
                )) : <div className="adm-empty" style={{ padding: 28 }}>Rien en attente 🎉</div>}
              </div>
            )}
          </div>
          <Link to="/" target="_blank" className="adm-icon-btn" aria-label="Voir le site" title="Voir le site"><ExternalLink size={16} /></Link>
        </header>
        <main className="adm-content" key={mkey}>{page}</main>
      </div>
    </div>
  );
}

/* Recherche globale — raccourci Ctrl/⌘ + K */
function GlobalSearch({ go }) {
  const [q, setQ] = useState(''); const [res, setRes] = useState([]); const [open, setOpen] = useState(false); const [i, setI] = useState(0);
  const ref = useRef(null);
  const LABEL = { users: 'Utilisateur', venues: 'Lieu', payments: 'Paiement' };
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus(); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return undefined; }
    const t = setTimeout(() => apiClient.get('/admin-panel/search/', { params: { q } }).then((r) => { setRes(r.data); setI(0); }).catch(() => setRes([])), 220);
    return () => clearTimeout(t);
  }, [q]);
  const pick = (r) => { go(r.type, '', r.type === 'payments' ? '' : r.title); setQ(''); setOpen(false); };
  return (
    <div className="adm-search">
      <Search size={15} />
      <input ref={ref} value={q} placeholder="Rechercher un compte, un lieu…" aria-label="Recherche globale"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 160)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(res.length - 1, x + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } else if (e.key === 'Enter' && res[i]) pick(res[i]); else if (e.key === 'Escape') { setOpen(false); e.target.blur(); } }} />
      <span className="adm-kbd">Ctrl K</span>
      {open && q.trim().length >= 2 && (
        <div className="adm-pop" style={{ left: 0, right: 'auto', minWidth: 320 }}>
          {res.length ? res.map((r, n) => (
            <button key={`${r.type}${r.id}`} className="adm-pop-row" data-on={n === i ? 1 : 0} onMouseDown={(e) => { e.preventDefault(); pick(r); }}>
              <span className="adm-badge">{LABEL[r.type]}</span><span style={{ flex: 1, minWidth: 0 }}><b>{r.title}</b><small className="adm-trunc">{r.sub}</small></span>
            </button>)) : <div style={{ padding: 16 }} className="adm-muted">Aucun résultat pour « {q} »</div>}
        </div>
      )}
    </div>
  );
}