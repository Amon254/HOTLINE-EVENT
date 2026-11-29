import React, { useState, useMemo } from 'react';
import { Plus, Download, UserCheck, UserX, Trash2, KeyRound, Crown, Pencil, Phone, MapPin } from 'lucide-react';
import apiClient from '../../api/client';
import { PageHead, Card, DataTable, Badge, Avatar, Switch, SearchBox, Chips, Modal, Field, Skeleton, useApi, useConfirm, act, fmtDt, ago, downloadExport } from './ui';

const ROLE = { client: ['', 'Utilisateur'], manager: ['info', 'Gestionnaire'], agent: ['good', 'Agent plateforme'], admin: ['gold', 'Admin'] };
const nm = (u) => `${u.first_name} ${u.last_name}`.trim() || u.username;

export default function Users({ me, jump, onChanged }) {
  const { data, loading, reload } = useApi('/admin-panel/users/');
  const [q, setQ] = useState(jump?.q || '');
  const [role, setRole] = useState('');
  const [state, setState] = useState(jump?.f || '');
  const [sel, setSel] = useState([]);
  const [modal, setModal] = useState(null);       // null | 'new' | user
  const [confirm, host] = useConfirm();
  const users = data || [];
  const done = () => { reload(); onChanged?.(); };

  const rows = useMemo(() => users.filter((u) =>
    (!role || u.role === role) &&
    (!state || (state === 'active' ? u.is_active : state === 'off' ? !u.is_active : state === 'pro' ? u.subscription?.slug?.endsWith('pro') && u.subscription.is_active : true)) &&
    (!q || `${u.username} ${u.email} ${u.first_name} ${u.last_name} ${u.phone}`.toLowerCase().includes(q.toLowerCase()))), [users, role, state, q]);

  const toggle = async (u) => { if (await act(() => apiClient.patch(`/admin-panel/users/${u.id}/`, { is_active: !u.is_active }), u.is_active ? 'Compte désactivé' : 'Compte activé')) done(); };
  const bulk = async (action) => {
    const label = { activate: 'activer', deactivate: 'désactiver', delete: 'supprimer définitivement' }[action];
    if (!(await confirm({ title: 'Action en masse', text: `Voulez-vous ${label} ${sel.length} compte(s) ? Votre propre compte est toujours épargné.`, danger: action !== 'activate', confirmLabel: 'Confirmer' }))) return;
    const r = await act(() => apiClient.post('/admin-panel/users/bulk/', { ids: sel, action }), 'Action effectuée');
    if (r) { setSel([]); done(); }
  };
  const cnt = (f) => users.filter(f).length;

  const columns = [
    { key: 'name', label: 'Compte', sortValue: nm, render: (u) => (
      <div className="adm-cell-main"><Avatar name={nm(u)} /><div style={{ minWidth: 0 }}><b>{nm(u)}</b><small className="adm-trunc">{u.email || '@' + u.username}</small></div></div>) },
    { key: 'role', label: 'Rôle', render: (u) => <Badge tone={ROLE[u.role]?.[0]}>{ROLE[u.role]?.[1] || u.role}</Badge> },
    { key: 'contact', label: 'Contact', sortable: false, render: (u) => (
      <div style={{ fontSize: 12.5 }}>{u.phone && <div><Phone size={11} /> {u.phone}</div>}{u.city && <div className="adm-faint"><MapPin size={11} /> {u.city}</div>}{!u.phone && !u.city && '—'}</div>) },
    { key: 'plan', label: 'Plan', sortValue: (u) => u.subscription?.plan, render: (u) => {
      const pro = u.subscription?.slug?.endsWith('pro') && u.subscription.is_active;
      return pro ? <Badge tone="gold"><Crown size={11} /> {u.subscription.plan}{u.subscription.expires_at ? ` · ${fmtDt(u.subscription.expires_at)}` : ''}</Badge> : <Badge>Gratuit</Badge>;
    } },
    { key: 'activity', label: 'Activité', sortValue: (u) => u.venues_count + u.reservations_count, render: (u) => (
      <div className="adm-num" style={{ fontSize: 12.5 }}>{u.role === 'manager' || u.venues_count > 0 ? <div>{u.venues_count} lieu(x)</div> : null}<div className="adm-faint">{u.reservations_count} demande(s)</div></div>) },
    { key: 'date_joined', label: 'Inscrit', render: (u) => <div style={{ fontSize: 12.5 }}><div>{fmtDt(u.date_joined)}</div><div className="adm-faint">connecté {u.last_login ? ago(u.last_login) : 'jamais'}</div></div> },
    { key: 'is_active', label: 'Actif', sortValue: (u) => (u.is_active ? 1 : 0), render: (u) => <Switch checked={u.is_active} disabled={u.id === me?.id} label={`Activer ${nm(u)}`} onChange={() => toggle(u)} /> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (u) => <button className="adm-btn sm" onClick={() => setModal(u)}><Pencil size={13} /> Gérer</button> },
  ];

  return (
    <>
      <PageHead title="Utilisateurs" sub={`${users.length} comptes · ${cnt((u) => !u.is_active)} suspendus`}>
        <button className="adm-btn" onClick={() => downloadExport('users')}><Download size={14} /> Exporter</button>
        <button className="adm-btn primary" onClick={() => setModal('new')}><Plus size={14} /> Nouveau compte</button>
      </PageHead>
      <Card>
        <div className="adm-toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Nom, email, téléphone…" />
          <Chips value={role} onChange={setRole} options={[['', 'Tous'], ['client', 'Utilisateurs', cnt((u) => u.role === 'client')], ['manager', 'Gestionnaires', cnt((u) => u.role === 'manager')], ['agent', 'Agents', cnt((u) => u.role === 'agent')], ['admin', 'Admins', cnt((u) => u.role === 'admin')]]} />
          <Chips value={state} onChange={setState} options={[['', 'Tous statuts'], ['active', 'Actifs'], ['off', 'Suspendus', cnt((u) => !u.is_active)], ['pro', 'Pro']]} />
        </div>
        {sel.length > 0 && (
          <div className="adm-bulk">
            <span>{sel.length} sélectionné(s)</span>
            <button className="adm-btn sm good" onClick={() => bulk('activate')}><UserCheck size={13} /> Activer</button>
            <button className="adm-btn sm" onClick={() => bulk('deactivate')}><UserX size={13} /> Désactiver</button>
            <button className="adm-btn sm danger" onClick={() => bulk('delete')}><Trash2 size={13} /> Supprimer</button>
            <button className="adm-btn sm ghost" onClick={() => setSel([])}>Annuler</button>
          </div>
        )}
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} selectable selected={sel} onSelect={setSel} pageSize={12} initialSort={{ key: 'date_joined', dir: 'desc' }} />}
      </Card>
      {modal && <UserModal user={modal === 'new' ? null : modal} me={me} onClose={() => setModal(null)} onDone={done} confirm={confirm} />}
      {host}
    </>
  );
}

function UserModal({ user, me, onClose, onDone, confirm }) {
  const isNew = !user;
  const [f, setF] = useState(user ? { first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone || '', city: user.city || '', role: user.role }
    : { username: '', password: '', first_name: '', last_name: '', email: '', phone: '', city: '', role: 'client' });
  const [pw, setPw] = useState(''); const [months, setMonths] = useState(1);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const isMe = user && me && user.id === me.id;
  const pro = user?.subscription?.slug?.endsWith('pro') && user.subscription.is_active;
  const proName = user?.role === 'client' ? 'Pro Utilisateur (5 000 F/mois)' : 'Pro Gestionnaire (10 000 F/mois)';
  const run = async (fn, msg, close) => { if (await act(fn, msg)) { onDone(); if (close) onClose(); } };
  return (
    <Modal title={isNew ? 'Nouveau compte' : nm(user)} onClose={onClose}>
      {isNew && <div className="adm-row"><div><Field label="Identifiant *"><input className="adm-input" value={f.username} onChange={set('username')} /></Field></div>
        <div><Field label="Mot de passe * (6 min.)"><input className="adm-input" type="password" value={f.password} onChange={set('password')} /></Field></div></div>}
      <div className="adm-row"><div><Field label="Prénom"><input className="adm-input" value={f.first_name} onChange={set('first_name')} /></Field></div>
        <div><Field label="Nom"><input className="adm-input" value={f.last_name} onChange={set('last_name')} /></Field></div></div>
      <Field label="Email"><input className="adm-input" type="email" value={f.email} onChange={set('email')} /></Field>
      <div className="adm-row"><div><Field label="Téléphone"><input className="adm-input" value={f.phone} onChange={set('phone')} /></Field></div>
        <div><Field label="Ville"><input className="adm-input" value={f.city} onChange={set('city')} /></Field></div></div>
      <Field label="Rôle"><select className="adm-select" value={f.role} onChange={set('role')} disabled={isMe} style={{ width: '100%' }}>
        <option value="client">Utilisateur</option><option value="manager">Gestionnaire de lieu</option><option value="agent">Agent de la plateforme (ajoute des lieux)</option><option value="admin">Administrateur</option></select></Field>
      <div className="adm-modal-foot" style={{ paddingTop: 14 }}>
        <button className="adm-btn" onClick={onClose}>Fermer</button>
        <button className="adm-btn primary" onClick={() => run(() => (isNew ? apiClient.post('/admin-panel/users/', f) : apiClient.patch(`/admin-panel/users/${user.id}/`, f)), isNew ? 'Compte créé' : 'Enregistré', true)}>{isNew ? 'Créer' : 'Enregistrer'}</button>
      </div>

      {!isNew && (
        <>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '20px 0 4px' }} />
          <Field label="Réinitialiser le mot de passe">
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="adm-input" type="password" placeholder="Nouveau mot de passe (6 min.)" value={pw} onChange={(e) => setPw(e.target.value)} />
              <button className="adm-btn" disabled={pw.length < 6} onClick={() => run(() => apiClient.post(`/admin-panel/users/${user.id}/password/`, { password: pw }), 'Mot de passe modifié').then(() => setPw(''))}><KeyRound size={14} /> Changer</button>
            </div>
          </Field>
          {user.role !== 'agent' && <Field label={`Abonnement — ${pro ? 'Pro actif' : 'plan gratuit'}`}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select className="adm-select" style={{ width: 120 }} value={months} onChange={(e) => setMonths(+e.target.value)}>{[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} mois</option>)}</select>
              <button className="adm-btn" onClick={() => run(() => apiClient.post(`/admin-panel/users/${user.id}/grant_pro/`, { months }), 'Pro accordé')}><Crown size={14} /> {pro ? 'Prolonger' : 'Offrir'} {proName.split(' (')[0]}</button>
              {pro && <button className="adm-btn danger" onClick={() => run(() => apiClient.post(`/admin-panel/users/${user.id}/revoke_pro/`, {}), 'Retour au plan gratuit')}>Révoquer</button>}
            </div>
          </Field>}
          {user.role === 'agent' && <p className="adm-faint" style={{ fontSize: 12.5, marginTop: 14 }}>Agent de la plateforme : lieux publiés directement, sans limite de plan, aucun accès à l'administration.</p>}
          {!isMe && (
            <div style={{ marginTop: 20 }}>
              <button className="adm-btn danger" onClick={async () => { if (await confirm({ title: 'Supprimer le compte', text: `Supprimer définitivement ${nm(user)} et ses données ? Pour une simple suspension, utilisez plutôt l'interrupteur « Actif ».`, danger: true, confirmLabel: 'Supprimer' })) run(() => apiClient.delete(`/admin-panel/users/${user.id}/`), 'Compte supprimé', true); }}><Trash2 size={14} /> Supprimer le compte</button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}