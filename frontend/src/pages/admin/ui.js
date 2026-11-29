import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { X, Search, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Inbox, ArrowUpRight, ArrowDownRight, AlertTriangle } from 'lucide-react';
import apiClient from '../../api/client';

/* ───────── Formats ───────── */
export const fmt = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(Number(n) || 0)).replace(/ | /g, ' ');
export const fmtF = (n) => `${fmt(n)} F`;
export const fmtDt = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDtTime = (d) => (d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const ago = (d) => {
  if (!d) return '—';
  const s = Math.max(1, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `il y a ${Math.floor(s / 86400)} j`;
  return fmtDt(d);
};
export const initials = (s) => (s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const errMsg = (e) => e?.response?.data?.error || e?.response?.data?.detail || 'Action impossible';

/** Exécute un appel API avec toast succès / erreur. Retourne true si OK. */
export async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast.success(okMsg); return r || true; }
  catch (e) { toast.error(errMsg(e)); return false; }
}

/** Chargement d'une ressource admin. */
export function useApi(url, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await apiClient.get(url); setData(r.data); setError(null); }
    catch (e) { setError(errMsg(e)); }
    finally { setLoading(false); }
  }, [url]);
  useEffect(() => { if (enabled) load(); }, [load, enabled]);
  return { data, setData, loading, error, reload: load };
}

/* ───────── Statuts ───────── */
export const STATUS = {
  venue: { active: ['good', 'Actif'], pending: ['warn', 'En attente'], inactive: ['', 'Inactif'] },
  reservation: { pending: ['warn', 'En attente'], confirmed: ['good', 'Confirmée'], cancelled: ['bad', 'Annulée'], completed: ['', 'Terminée'] },
  payment: { pending: ['warn', 'En attente'], confirmed: ['good', 'Confirmé'], rejected: ['bad', 'Rejeté'] },
};
export function StatusBadge({ kind, value }) {
  const [tone, label] = (STATUS[kind] || {})[value] || ['', value];
  return <Badge tone={tone} dot>{label}</Badge>;
}
export function Badge({ tone = '', dot, children, title }) {
  return <span className={`adm-badge ${tone}`} title={title}>{dot && <i />}{children}</span>;
}

/* ───────── Briques ───────── */
export function PageHead({ title, sub, children }) {
  return (
    <div className="adm-page-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {children && <div className="adm-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, sub, action, children, pad, style, className = '' }) {
  return (
    <section className={`adm-card ${pad ? 'adm-card-pad' : ''} ${className}`} style={style}>
      {(title || action) && (
        <div className="adm-card-head"><div><h3>{title}</h3>{sub && <small>{sub}</small>}</div>{action}</div>
      )}
      {children}
    </section>
  );
}

export function Stat({ icon: Icon, label, value, unit, sub, delta, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="adm-card adm-stat" onClick={onClick} style={onClick ? { cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit' } : undefined}>
      <div className="adm-stat-top"><span>{label}</span>{Icon && <span className="adm-stat-ico"><Icon size={16} /></span>}</div>
      <div className="adm-stat-val adm-num">{value}{unit && <small>{unit}</small>}</div>
      <div className="adm-stat-sub">
        {delta != null && (
          <span className={`adm-delta ${delta >= 0 ? 'up' : 'down'}`}>
            {delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}{Math.abs(delta)}%
          </span>
        )}
        {sub}
      </div>
    </Tag>
  );
}

export function Switch({ checked, onChange, disabled, label }) {
  return <button type="button" role="switch" aria-checked={!!checked} aria-label={label} disabled={disabled} className="adm-switch" onClick={() => onChange(!checked)} />;
}

export function Empty({ icon: Icon = Inbox, text = 'Aucun résultat' }) {
  return <div className="adm-empty"><Icon size={30} /><div>{text}</div></div>;
}

export function Skeleton({ rows = 5 }) {
  return <div style={{ padding: 16, display: 'grid', gap: 10 }}>{Array.from({ length: rows }).map((_, i) => <div key={i} className="adm-skel" style={{ height: 38 }} />)}</div>;
}

export function Avatar({ name }) { return <span className="adm-avatar">{initials(name)}</span>; }

export function SearchBox({ value, onChange, placeholder = 'Rechercher…' }) {
  return (
    <div className="adm-search">
      <Search size={15} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} style={{ paddingRight: 12 }} />
    </div>
  );
}

export function Chips({ value, onChange, options }) {
  return (
    <div className="adm-chips" role="group">
      {options.map(([v, label, n]) => (
        <button key={v} type="button" className="adm-chip" aria-pressed={value === v} onClick={() => onChange(v)}>
          {label}{n != null && <em>{n}</em>}
        </button>
      ))}
    </div>
  );
}

/* ───────── Modale + confirmation ───────── */
export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="adm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`adm-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="adm-modal-head">
          <h3>{title}</h3>
          <button className="adm-btn sm ghost" onClick={onClose} aria-label="Fermer"><X size={16} /></button>
        </div>
        <div className="adm-modal-body">{children}</div>
      </div>
    </div>
  );
}

/** const [confirm, host] = useConfirm();  if (await confirm({title, text, danger})) … ; rendre {host} */
export function useConfirm() {
  const [st, setSt] = useState(null);
  const confirm = useCallback((opts) => new Promise((res) => setSt({ ...opts, res })), []);
  const close = (v) => { st.res(v); setSt(null); };
  const host = st && (
    <Modal title={st.title || 'Confirmer'} onClose={() => close(false)}>
      <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
        {st.danger && <AlertTriangle size={22} style={{ color: 'var(--bad)', flexShrink: 0 }} />}
        <p style={{ margin: 0, lineHeight: 1.55 }}>{st.text}</p>
      </div>
      <div className="adm-modal-foot">
        <button className="adm-btn" onClick={() => close(false)}>Annuler</button>
        <button className={`adm-btn ${st.danger ? 'danger' : 'primary'}`} onClick={() => close(true)} autoFocus>{st.confirmLabel || 'Confirmer'}</button>
      </div>
    </Modal>
  );
  return [confirm, host];
}

export function Field({ label, children }) { return <><label className="adm-label">{label}</label>{children}</>; }

/* ───────── Tableau de données ───────── */
export function DataTable({ rows, columns, rowKey = 'id', pageSize = 12, selectable, selected = [], onSelect, empty, initialSort }) {
  const [sort, setSort] = useState(initialSort || null);   // {key, dir}
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const val = (r) => (col?.sortValue ? col.sortValue(r) : r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true });
      return sort.dir === 'asc' ? c : -c;
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  useEffect(() => { if (page > pages - 1) setPage(0); }, [pages, page]);
  const view = sorted.slice(page * pageSize, page * pageSize + pageSize);
  const allOn = view.length > 0 && view.every((r) => selected.includes(r[rowKey]));
  const toggleAll = () => onSelect(allOn ? selected.filter((id) => !view.some((r) => r[rowKey] === id)) : [...new Set([...selected, ...view.map((r) => r[rowKey])])]);
  const toggle = (id) => onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const head = (c) => {
    const on = sort?.key === c.key;
    const isSortable = c.sortable !== false && c.label;
    return (
      <th key={c.key} style={{ textAlign: c.align || 'left', width: c.width }} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        {isSortable ? (
          <button onClick={() => setSort(on ? (sort.dir === 'asc' ? { key: c.key, dir: 'desc' } : null) : { key: c.key, dir: 'asc' })}>
            {c.label}{on && (sort.dir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
          </button>
        ) : c.label}
      </th>
    );
  };
  if (!rows.length) return empty || <Empty />;
  return (
    <>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr>
            {selectable && <th style={{ width: 40 }}><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Tout sélectionner" style={{ accentColor: 'var(--accent)' }} /></th>}
            {columns.map(head)}
          </tr></thead>
          <tbody>
            {view.map((r) => (
              <tr key={r[rowKey]} data-sel={selected.includes(r[rowKey]) ? 1 : 0}>
                {selectable && <td><input type="checkbox" checked={selected.includes(r[rowKey])} onChange={() => toggle(r[rowKey])} aria-label="Sélectionner" style={{ accentColor: 'var(--accent)' }} /></td>}
                {columns.map((c) => <td key={c.key} style={{ textAlign: c.align || 'left' }}>{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-pager">
        <span>{sorted.length} résultat{sorted.length > 1 ? 's' : ''} · page {page + 1} / {pages}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="adm-btn sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Page précédente"><ChevronLeft size={14} /></button>
          <button className="adm-btn sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Page suivante"><ChevronRight size={14} /></button>
        </div>
      </div>
    </>
  );
}

/* ───────── Graphiques (SVG, couleurs via variables de thème) ───────── */
export const SERIES = ['var(--s1)', 'var(--s3)', 'var(--s2)', 'var(--s4)'];

const niceMax = (m) => { if (m <= 5) return 5; const p = 10 ** Math.floor(Math.log10(m)); const n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.0', '')} k` : String(n));

function Tip({ x, y, title, rows }) {
  return (
    <div className="adm-tip" style={{ left: x, top: y }}>
      <b>{title}</b>
      {rows.map((r, i) => <span key={i}><i style={{ background: r.color }} />{r.label} : <b style={{ display: 'inline', margin: 0, color: 'var(--ink)' }}>{r.value}</b></span>)}
    </div>
  );
}

export function Legend({ items }) {
  if (!items || items.length < 2) return null;
  return <div className="adm-legend">{items.map((s, i) => <span key={i}><i style={{ background: s.color }} />{s.label}</span>)}</div>;
}

/** Courbes multi-séries avec repère + infobulle. series: [{key,label,color,format}] */
export function LineChart({ data, labelKey, series, height = 220, money }) {
  const [hi, setHi] = useState(null);
  const W = 640, H = height, L = 46, R = 12, T = 12, B = 26;
  if (!data?.length) return <Empty text="Pas encore de données" />;
  const max = niceMax(Math.max(...data.flatMap((d) => series.map((s) => d[s.key] || 0)), 1));
  const x = (i) => L + (data.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (data.length - 1));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const ticks = [0, .2, .4, .6, .8, 1].map((t) => t * max);
  const every = Math.ceil(data.length / 7);
  const fv = (s, v) => (s.format ? s.format(v) : money ? fmtF(v) : fmt(v));
  const tipRows = hi != null ? series.map((s) => ({ label: s.label, value: fv(s, data[hi][s.key] || 0), color: s.color })) : [];
  return (
    <div className="adm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graphique en courbes"
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHi(Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / (W - L - R)) * (data.length - 1))))); }}
        onMouseLeave={() => setHi(null)}>
        {ticks.map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth="1" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{compact(Math.round(t))}</text></g>)}
        {data.map((d, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 6} textAnchor="middle">{d[labelKey]}</text> : null))}
        {series.map((s, si) => {
          const pts = data.map((d, i) => [x(i), y(d[s.key] || 0)]);
          const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
          return (
            <g key={s.key}>
              {si === 0 && series.length === 1 && <path d={`${path} L${pts[pts.length - 1][0]},${H - B} L${pts[0][0]},${H - B} Z`} fill={s.color} opacity=".1" />}
              <path d={path} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {data.length <= 14 && pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3.5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />)}
            </g>
          );
        })}
        {hi != null && <g><line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} stroke="var(--ink-3)" strokeDasharray="3 3" />{series.map((s) => <circle key={s.key} cx={x(hi)} cy={y(data[hi][s.key] || 0)} r="5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />)}</g>}
      </svg>
      {hi != null && <Tip x={`${(x(hi) / W) * 100}%`} y={8} title={data[hi][labelKey]} rows={tipRows} />}
      <Legend items={series} />
    </div>
  );
}

/** Barres verticales (une série, ou deux empilées). */
export function BarChart({ data, labelKey, valueKey, secondKey, labels = [], height = 200, money, color = SERIES[0], color2 = SERIES[1] }) {
  const [hi, setHi] = useState(null);
  const W = 640, H = height, L = 46, R = 8, T = 10, B = 26;
  if (!data?.length) return <Empty text="Pas encore de données" />;
  const max = niceMax(Math.max(...data.map((d) => d[valueKey] || 0), 1));
  const bw = (W - L - R) / data.length;
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const every = Math.ceil(data.length / 8);
  return (
    <div className="adm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graphique en barres">
        {[0, .2, .4, .6, .8, 1].map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={y(t * max)} y2={y(t * max)} stroke="var(--grid)" /><text x={L - 8} y={y(t * max) + 4} textAnchor="end">{compact(Math.round(t * max))}</text></g>)}
        {data.map((d, i) => {
          const w = Math.min(34, bw - 6), cx = L + bw * i + bw / 2, v = d[valueKey] || 0, v2 = secondKey ? d[secondKey] || 0 : 0;
          return (
            <g key={i} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} style={{ cursor: 'default' }}>
              <rect x={L + bw * i} y={T} width={bw} height={H - T - B} fill="transparent" />
              <rect x={cx - w / 2} y={y(v)} width={w} height={Math.max(0, H - B - y(v))} rx="4" fill={color} opacity={hi == null || hi === i ? 1 : .45} />
              {secondKey && <rect x={cx - w / 2} y={y(v2)} width={w} height={Math.max(0, H - B - y(v2))} rx="4" fill={color2} opacity={hi == null || hi === i ? 1 : .45} stroke="var(--surface)" strokeWidth="2" />}
              {i % every === 0 && <text x={cx} y={H - 6} textAnchor="middle">{d[labelKey]}</text>}
            </g>
          );
        })}
      </svg>
      {hi != null && <Tip x={`${((L + bw * hi + bw / 2) / W) * 100}%`} y={4} title={data[hi][labelKey]}
        rows={[{ label: labels[0] || 'Total', value: money ? fmtF(data[hi][valueKey]) : fmt(data[hi][valueKey]), color }, ...(secondKey ? [{ label: labels[1] || '', value: fmt(data[hi][secondKey]), color: color2 }] : [])]} />}
      {secondKey && <Legend items={[{ label: labels[0], color }, { label: labels[1], color: color2 }]} />}
    </div>
  );
}

/** Anneau + légende. items: [{label, value}] */
export function Donut({ items, center }) {
  const [hi, setHi] = useState(null);
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  if (!items.length) return <Empty text="Pas encore de données" />;
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'center', padding: '14px 20px 18px', flexWrap: 'wrap' }}>
      <svg viewBox="0 0 140 140" width="124" height="124" role="img" aria-label="Répartition">
        <g transform="rotate(-90 70 70)">
          {items.map((it, i) => {
            const len = (it.value / total) * C; const el = (
              <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={SERIES[i % SERIES.length]} strokeWidth={hi === i ? 20 : 16}
                strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-off} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} />
            ); off += len; return el;
          })}
        </g>
        <text x="70" y="68" textAnchor="middle" style={{ fill: 'var(--ink)', fontSize: 20, fontWeight: 700 }}>{hi != null ? items[hi].value : center ?? total}</text>
        <text x="70" y="86" textAnchor="middle" style={{ fontSize: 10, fill: 'var(--ink-2)' }}>{hi != null ? items[hi].label : 'au total'}</text>
      </svg>
      <div style={{ flex: 1, minWidth: 130, display: 'grid', gap: 8 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <i style={{ width: 10, height: 10, borderRadius: 3, background: SERIES[i % SERIES.length], display: 'inline-block' }} />
            <span style={{ flex: 1 }}>{it.label}</span><b className="adm-num">{it.value}</b><span className="adm-faint adm-num" style={{ width: 36, textAlign: 'right', fontSize: 12 }}>{Math.round((it.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Classement en barres horizontales. */
export function HBars({ items, color = SERIES[0], fmtValue = fmt }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  if (!items.length) return <Empty text="Pas encore de données" />;
  return (
    <div style={{ padding: '10px 20px 16px' }}>
      {items.map((it, i) => (
        <div key={i} className="adm-bar-row">
          <div style={{ width: 150, minWidth: 90 }}><div className="adm-trunc" style={{ maxWidth: 150, fontWeight: 600 }}>{it.label}</div>{it.sub && <small className="adm-faint">{it.sub}</small>}</div>
          <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${(it.value / max) * 100}%`, background: color }} /></div>
          <b className="adm-num" style={{ width: 70, textAlign: 'right' }}>{fmtValue(it.value)}</b>
        </div>
      ))}
    </div>
  );
}

/** Téléchargement d'un export CSV (requête authentifiée). */
export async function downloadExport(kind) {
  try {
    const r = await apiClient.get(`/admin-panel/export/${kind}/`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([r.data], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success('Export téléchargé');
  } catch (e) { toast.error('Export impossible'); }
}