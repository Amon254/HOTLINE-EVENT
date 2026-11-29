import React, { useState, useMemo } from 'react';
import { Check, Star, Pencil, Trash2, Download, Eye, Plus, ExternalLink, MapPin } from 'lucide-react';
import apiClient from '../../api/client';
import { PageHead, Card, DataTable, StatusBadge, Badge, Switch, SearchBox, Chips, Modal, Field, Skeleton, Empty, useApi, useConfirm, act, fmt, fmtF, fmtDt, ago, downloadExport } from './ui';

/* ───────── Lieux ───────── */
export function Venues({ jump, onChanged }) {
  const { data, loading, reload } = useApi('/admin-panel/venues/');
  const [q, setQ] = useState(jump?.q || ''); const [st, setSt] = useState(jump?.f || '');
  const [edit, setEdit] = useState(null);
  const [confirm, host] = useConfirm();
  const all = data || [];
  const done = () => { reload(); onChanged?.(); };
  const rows = useMemo(() => all.filter((v) => (!st || v.status === st) && (!q || `${v.name} ${v.city} ${v.district} ${v.manager}`.toLowerCase().includes(q.toLowerCase()))), [all, st, q]);
  const patch = async (v, body, msg) => { if (await act(() => apiClient.patch(`/admin-panel/venues/${v.id}/`, body), msg)) done(); };
  const n = (s) => all.filter((v) => v.status === s).length;
  const columns = [
    { key: 'name', label: 'Lieu', render: (v) => <div className="adm-cell-main"><div style={{ minWidth: 0 }}><b className="adm-trunc">{v.name}</b><small><MapPin size={11} /> {v.district ? `${v.district}, ` : ''}{v.city}</small></div></div> },
    { key: 'category', label: 'Catégorie', render: (v) => <Badge>{v.category}</Badge> },
    { key: 'manager', label: 'Gestionnaire', render: (v) => <span className="adm-muted">{v.manager}</span> },
    { key: 'price_per_day', label: 'Prix / jour', align: 'right', render: (v) => <span className="adm-num">{fmtF(v.price_per_day)}</span> },
    { key: 'capacity_max', label: 'Capacité', align: 'right', render: (v) => <span className="adm-num">{v.capacity_max}</span> },
    { key: 'views_count', label: 'Vues', align: 'right', render: (v) => <span className="adm-num"><Eye size={11} /> {fmt(v.views_count)}</span> },
    { key: 'average_rating', label: 'Note', align: 'right', render: (v) => v.average_rating ? <span className="adm-num"><Star size={11} fill="var(--s4)" color="var(--s4)" /> {v.average_rating} <small className="adm-faint">({v.rev_count})</small></span> : <span className="adm-faint">—</span> },
    { key: 'status', label: 'Statut', render: (v) => <StatusBadge kind="venue" value={v.status} /> },
    { key: 'is_featured', label: 'Vedette', sortValue: (v) => (v.is_featured ? 1 : 0), render: (v) => <Switch checked={v.is_featured} label="Vedette" onChange={() => patch(v, { is_featured: !v.is_featured }, v.is_featured ? 'Retiré des vedettes' : 'Mis en vedette')} /> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (v) => (
      <div className="adm-row-actions">
        {v.status === 'pending' && <button className="adm-btn sm good" onClick={() => patch(v, { status: 'active' }, 'Lieu approuvé')}><Check size={13} /> Approuver</button>}
        {v.status === 'active' && <button className="adm-btn sm" onClick={() => patch(v, { status: 'inactive' }, 'Lieu désactivé')}>Désactiver</button>}
        {v.status === 'inactive' && <button className="adm-btn sm" onClick={() => patch(v, { status: 'active' }, 'Lieu activé')}>Activer</button>}
        <button className="adm-btn sm" onClick={() => setEdit(v)}><Pencil size={13} /></button>
        <a className="adm-btn sm ghost" href={`/lieux/${v.slug}`} target="_blank" rel="noreferrer" aria-label="Voir la fiche"><ExternalLink size={13} /></a>
      </div>) },
  ];
  return (
    <>
      <PageHead title="Lieux" sub={`${all.length} lieux · ${n('pending')} en attente de validation`}>
        <button className="adm-btn" onClick={() => downloadExport('venues')}><Download size={14} /> Exporter</button>
      </PageHead>
      <Card>
        <div className="adm-toolbar"><SearchBox value={q} onChange={setQ} placeholder="Nom, ville, gestionnaire…" />
          <Chips value={st} onChange={setSt} options={[['', 'Tous', all.length], ['pending', 'En attente', n('pending')], ['active', 'Actifs', n('active')], ['inactive', 'Inactifs', n('inactive')]]} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} initialSort={{ key: 'status', dir: 'desc' }} />}
      </Card>
      {edit && <VenueModal venue={edit} onClose={() => setEdit(null)} onDone={done} confirm={confirm} />}
      {host}
    </>
  );
}

function VenueModal({ venue, onClose, onDone, confirm }) {
  const { data: cats } = useApi('/admin-panel/categories/');
  const { data: users } = useApi('/admin-panel/users/');
  const [f, setF] = useState({ name: venue.name, city: venue.city, district: venue.district || '', price_per_day: venue.price_per_day, capacity_max: venue.capacity_max, status: venue.status, is_featured: venue.is_featured, manager_id: venue.manager_id, category: '' });
  const catId = f.category || (cats || []).find((c) => c.name === venue.category)?.id || '';
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const managers = (users || []).filter((u) => ['manager', 'agent', 'admin'].includes(u.role));
  const save = async () => {
    const body = { ...f, is_featured: !!f.is_featured, category: catId || undefined };
    if (!body.category) delete body.category;
    if (await act(() => apiClient.patch(`/admin-panel/venues/${venue.id}/`, body), 'Lieu mis à jour')) { onDone(); onClose(); }
  };
  return (
    <Modal title={`Modifier — ${venue.name}`} onClose={onClose}>
      <Field label="Nom"><input className="adm-input" value={f.name} onChange={set('name')} /></Field>
      <div className="adm-row"><div><Field label="Ville"><input className="adm-input" value={f.city} onChange={set('city')} /></Field></div><div><Field label="Quartier"><input className="adm-input" value={f.district} onChange={set('district')} /></Field></div>
        <div><Field label="Prix / jour (F)"><input className="adm-input" type="number" value={f.price_per_day} onChange={set('price_per_day')} /></Field></div><div><Field label="Capacité max"><input className="adm-input" type="number" value={f.capacity_max} onChange={set('capacity_max')} /></Field></div></div>
      <div className="adm-row"><div><Field label="Catégorie"><select className="adm-select" style={{ width: '100%' }} value={catId} onChange={set('category')}><option value="">—</option>{(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
        <div><Field label="Statut"><select className="adm-select" style={{ width: '100%' }} value={f.status} onChange={set('status')}><option value="active">Actif</option><option value="pending">En attente</option><option value="inactive">Inactif</option></select></Field></div></div>
      <Field label="Gestionnaire"><select className="adm-select" style={{ width: '100%' }} value={f.manager_id} onChange={(e) => setF((x) => ({ ...x, manager_id: +e.target.value }))}>
        {managers.map((u) => <option key={u.id} value={u.id}>{`${u.first_name} ${u.last_name}`.trim() || u.username} (@{u.username})</option>)}</select></Field>
      <label className="adm-check" style={{ marginTop: 14 }}><input type="checkbox" checked={!!f.is_featured} onChange={(e) => setF((x) => ({ ...x, is_featured: e.target.checked }))} /> <Star size={13} /> Lieu en vedette</label>
      <div className="adm-modal-foot" style={{ justifyContent: 'space-between' }}>
        <button className="adm-btn danger" onClick={async () => { if (await confirm({ title: 'Supprimer le lieu', text: `Supprimer « ${venue.name} » ainsi que ses réservations et avis ? Cette action est définitive.`, danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/venues/${venue.id}/`), 'Lieu supprimé')) { onDone(); onClose(); } }}><Trash2 size={14} /> Supprimer</button>
        <div style={{ display: 'flex', gap: 8 }}><button className="adm-btn" onClick={onClose}>Annuler</button><button className="adm-btn primary" onClick={save}>Enregistrer</button></div>
      </div>
    </Modal>
  );
}

/* ───────── Réservations ───────── */
export function Reservations({ jump, onChanged }) {
  const { data, loading, reload } = useApi('/admin-panel/reservations/');
  const [st, setSt] = useState(jump?.f || ''); const [q, setQ] = useState(jump?.q || '');
  const [confirm, host] = useConfirm();
  const all = data || [];
  const rows = useMemo(() => all.filter((r) => (!st || r.status === st) && (!q || `${r.venue} ${r.client} ${r.event_type}`.toLowerCase().includes(q.toLowerCase()))), [all, st, q]);
  const done = () => { reload(); onChanged?.(); };
  const n = (s) => all.filter((r) => r.status === s).length;
  const columns = [
    { key: 'venue', label: 'Lieu', render: (r) => <b>{r.venue}</b> },
    { key: 'client', label: 'Client', render: (r) => <div className="adm-cell-main"><div><b>{r.client}</b><small>{r.client_email}</small></div></div> },
    { key: 'event_date', label: 'Événement', render: (r) => <div><b>{fmtDt(r.event_date)}</b><small className="adm-faint" style={{ display: 'block' }}>{r.event_type} · {r.guests_count} invités</small></div> },
    { key: 'total_price', label: 'Total', align: 'right', render: (r) => <b className="adm-num">{fmtF(r.total_price)}</b> },
    { key: 'status', label: 'Statut', render: (r) => <StatusBadge kind="reservation" value={r.status} /> },
    { key: 'created_at', label: 'Reçue', render: (r) => <span className="adm-muted">{ago(r.created_at)}</span> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (r) => (
      <div className="adm-row-actions">
        <select className="adm-select" style={{ height: 30, minWidth: 130, fontSize: 12 }} value={r.status} aria-label="Changer le statut"
          onChange={async (e) => { if (await act(() => apiClient.patch(`/admin-panel/reservations/${r.id}/`, { status: e.target.value }), 'Statut mis à jour')) done(); }}>
          <option value="pending">En attente</option><option value="confirmed">Confirmée</option><option value="cancelled">Annulée</option><option value="completed">Terminée</option></select>
        <button className="adm-btn sm ghost" aria-label="Supprimer" onClick={async () => { if (await confirm({ title: 'Supprimer la réservation', text: 'Elle sera effacée définitivement.', danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/reservations/${r.id}/`), 'Supprimée')) done(); }}><Trash2 size={13} /></button>
      </div>) },
  ];
  return (
    <>
      <PageHead title="Réservations" sub={`${all.length} demandes · ${n('pending')} en attente`}>
        <button className="adm-btn" onClick={() => downloadExport('reservations')}><Download size={14} /> Exporter</button>
      </PageHead>
      <Card>
        <div className="adm-toolbar"><SearchBox value={q} onChange={setQ} placeholder="Lieu, client, type d'événement…" />
          <Chips value={st} onChange={setSt} options={[['', 'Toutes', all.length], ['pending', 'En attente', n('pending')], ['confirmed', 'Confirmées', n('confirmed')], ['completed', 'Terminées', n('completed')], ['cancelled', 'Annulées', n('cancelled')]]} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} initialSort={{ key: 'created_at', dir: 'desc' }} />}
      </Card>{host}
    </>
  );
}

/* ───────── Avis ───────── */
export function Reviews() {
  const { data, loading, reload } = useApi('/admin-panel/reviews/');
  const [q, setQ] = useState(''); const [confirm, host] = useConfirm();
  const rows = useMemo(() => (data || []).filter((r) => !q || `${r.venue} ${r.author} ${r.comment} ${r.title}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const columns = [
    { key: 'venue', label: 'Lieu', render: (r) => <b>{r.venue}</b> },
    { key: 'author', label: 'Auteur' },
    { key: 'rating', label: 'Note', render: (r) => <span className="adm-num" style={{ whiteSpace: 'nowrap' }}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={12} fill={i <= r.rating ? 'var(--s4)' : 'none'} color={i <= r.rating ? 'var(--s4)' : 'var(--ink-3)'} />)}</span> },
    { key: 'comment', label: 'Avis', sortable: false, render: (r) => <div style={{ maxWidth: 420 }}>{r.title && <b>{r.title}</b>}<div className="adm-muted" style={{ fontSize: 12.5 }}>{r.comment}</div></div> },
    { key: 'created_at', label: 'Date', render: (r) => <span className="adm-muted">{fmtDt(r.created_at)}</span> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (r) => <button className="adm-btn sm danger" onClick={async () => { if (await confirm({ title: "Supprimer l'avis", text: 'Cet avis sera supprimé du site.', danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/reviews/${r.id}/`), 'Avis supprimé')) reload(); }}><Trash2 size={13} /> Supprimer</button> },
  ];
  return (
    <>
      <PageHead title="Avis" sub={`${(data || []).length} avis publiés — modérez les contenus inappropriés`} />
      <Card><div className="adm-toolbar"><SearchBox value={q} onChange={setQ} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} initialSort={{ key: 'created_at', dir: 'desc' }} empty={<Empty text="Aucun avis" />} />}</Card>{host}
    </>
  );
}

/* ───────── Catégories ───────── */
export function Categories({ onChanged }) {
  const { data, loading, reload } = useApi('/admin-panel/categories/');
  const [name, setName] = useState(''); const [ren, setRen] = useState(null); const [confirm, host] = useConfirm();
  const add = async () => { if (name.trim() && await act(() => apiClient.post('/admin-panel/categories/', { name }), 'Catégorie ajoutée')) { setName(''); reload(); onChanged?.(); } };
  const columns = [
    { key: 'name', label: 'Nom', render: (c) => <b>{c.name}</b> },
    { key: 'slug', label: 'Identifiant', render: (c) => <code className="adm-muted">{c.slug}</code> },
    { key: 'venues_count', label: 'Lieux', align: 'right', render: (c) => <span className="adm-num">{c.venues_count}</span> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (c) => (
      <div className="adm-row-actions"><button className="adm-btn sm" onClick={() => setRen({ ...c })}><Pencil size={13} /> Renommer</button>
        <button className="adm-btn sm danger" aria-label="Supprimer" onClick={async () => { if (await confirm({ title: 'Supprimer la catégorie', text: `« ${c.name} » sera supprimée. Les ${c.venues_count} lieux associés resteront sans catégorie.`, danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/categories/${c.id}/`), 'Supprimée')) { reload(); onChanged?.(); } }}><Trash2 size={13} /></button></div>) },
  ];
  return (
    <>
      <PageHead title="Catégories" sub="Types d'espaces proposés sur la plateforme (salle de mariage, jardin, hôtel…)" />
      <Card>
        <div className="adm-toolbar"><input className="adm-input" style={{ maxWidth: 300 }} placeholder="Nouvelle catégorie…" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="adm-btn primary" onClick={add}><Plus size={14} /> Ajouter</button></div>
        {loading ? <Skeleton rows={4} /> : <DataTable rows={data || []} columns={columns} pageSize={20} />}
      </Card>
      {ren && <Modal title="Renommer la catégorie" onClose={() => setRen(null)}>
        <Field label="Nom"><input className="adm-input" value={ren.name} onChange={(e) => setRen({ ...ren, name: e.target.value })} autoFocus /></Field>
        <div className="adm-modal-foot"><button className="adm-btn" onClick={() => setRen(null)}>Annuler</button>
          <button className="adm-btn primary" onClick={async () => { if (ren.name.trim() && await act(() => apiClient.patch(`/admin-panel/categories/${ren.id}/`, { name: ren.name.trim() }), 'Catégorie renommée')) { setRen(null); reload(); onChanged?.(); } }}>Enregistrer</button></div></Modal>}
      {host}
    </>
  );
}