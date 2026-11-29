import React, { useState, useMemo } from 'react';
import { Eye, Trash2, Zap, Download, Sun, Moon, MonitorSmartphone, ShieldCheck, Keyboard, History } from 'lucide-react';
import apiClient from '../../api/client';
import { PageHead, Card, DataTable, Badge, SearchBox, Chips, Modal, Skeleton, Empty, useApi, useConfirm, act, fmtDtTime, ago, downloadExport } from './ui';

/* ───────── Conversations (supervision) ───────── */
export function Messages({ jump }) {
  const { data, loading, reload } = useApi('/admin-panel/conversations/');
  const [q, setQ] = useState(jump?.q || ''); const [pr, setPr] = useState(jump?.f || '');
  const [open, setOpen] = useState(null); const [confirm, host] = useConfirm();
  const all = data || [];
  const rows = useMemo(() => all.filter((c) => (!pr || c.is_priority) && (!q || `${c.venue} ${c.client} ${c.manager} ${c.last}`.toLowerCase().includes(q.toLowerCase()))), [all, q, pr]);
  const columns = [
    { key: 'venue', label: 'Lieu', render: (c) => <b>{c.venue}</b> },
    { key: 'client', label: 'Client', render: (c) => <span>{c.client}{c.is_priority && <> <Badge tone="gold"><Zap size={10} /> Prioritaire</Badge></>}</span> },
    { key: 'manager', label: 'Gestionnaire', render: (c) => <span className="adm-muted">{c.manager}</span> },
    { key: 'last', label: 'Dernier message', sortable: false, render: (c) => <span className="adm-muted adm-trunc" style={{ display: 'block' }}>{c.last || '—'}</span> },
    { key: 'messages', label: 'Msgs', align: 'right', render: (c) => <span className="adm-num">{c.messages}</span> },
    { key: 'updated_at', label: 'Activité', render: (c) => <span className="adm-muted">{ago(c.updated_at)}</span> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (c) => (
      <div className="adm-row-actions"><button className="adm-btn sm" onClick={() => setOpen(c.id)}><Eye size={13} /> Lire</button>
        <button className="adm-btn sm ghost" aria-label="Supprimer" onClick={async () => { if (await confirm({ title: 'Supprimer la conversation', text: 'Tous les messages de cet échange seront effacés.', danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/conversations/${c.id}/`), 'Conversation supprimée')) reload(); }}><Trash2 size={13} /></button></div>) },
  ];
  return (
    <>
      <PageHead title="Conversations" sub="Supervision des échanges entre utilisateurs et gestionnaires" />
      <Card>
        <div className="adm-toolbar"><SearchBox value={q} onChange={setQ} placeholder="Lieu, client, message…" />
          <Chips value={pr} onChange={setPr} options={[['', 'Toutes', all.length], ['1', 'Prioritaires (Pro)', all.filter((c) => c.is_priority).length]]} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} initialSort={{ key: 'updated_at', dir: 'desc' }} empty={<Empty text="Aucune conversation" />} />}
      </Card>
      {open && <Thread id={open} onClose={() => setOpen(null)} />}{host}
    </>
  );
}

function Thread({ id, onClose }) {
  const { data, loading } = useApi(`/admin-panel/conversations/?id=${id}`);
  return (
    <Modal title={data ? `${data.venue} — ${data.client} ↔ ${data.manager}` : 'Conversation'} onClose={onClose} wide>
      {loading ? <Skeleton rows={3} /> : (
        <div className="adm-chat" style={{ marginTop: 12 }}>
          {data.messages.map((m) => (
            <div key={m.id} className={`adm-msg ${m.is_client ? '' : 'mine'}`}><small>{m.sender} · {fmtDtTime(m.created_at)}</small>{m.body}</div>))}
          {!data.messages.length && <Empty text="Aucun message" />}
        </div>)}
    </Modal>
  );
}

/* ───────── Journal d'activité ───────── */
const RES = { users: 'Utilisateurs', venues: 'Lieux', payments: 'Paiements', reservations: 'Réservations', reviews: 'Avis', categories: 'Catégories', plans: 'Plans', conversations: 'Conversations' };
export function Logs() {
  const { data, loading } = useApi('/admin-panel/logs/');
  const [q, setQ] = useState(''); const [res, setRes] = useState('');
  const all = data || [];
  const rows = useMemo(() => all.filter((l) => (!res || l.resource === res) && (!q || `${l.actor} ${l.action} ${l.detail}`.toLowerCase().includes(q.toLowerCase()))), [all, q, res]);
  const columns = [
    { key: 'created_at', label: 'Date', render: (l) => <span className="adm-muted adm-num">{fmtDtTime(l.created_at)}</span> },
    { key: 'actor', label: 'Administrateur', render: (l) => <b>{l.actor}</b> },
    { key: 'action', label: 'Action', render: (l) => <span>{l.action}{l.target_id && <span className="adm-faint"> #{l.target_id}</span>}</span> },
    { key: 'detail', label: 'Détail', sortable: false, render: (l) => <span className="adm-muted adm-trunc" style={{ display: 'block', maxWidth: 380 }} title={l.detail}>{l.detail || '—'}</span> },
    { key: 'ip', label: 'Adresse IP', render: (l) => <code className="adm-faint">{l.ip || '—'}</code> },
  ];
  return (
    <>
      <PageHead title="Journal d'activité" sub="Trace de toutes les actions effectuées depuis le tableau de bord (500 dernières)" />
      <Card>
        <div className="adm-toolbar"><SearchBox value={q} onChange={setQ} placeholder="Administrateur, action…" />
          <Chips value={res} onChange={setRes} options={[['', 'Tout'], ...Object.entries(RES).slice(0, 6)]} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} pageSize={15} empty={<Empty icon={History} text="Aucune action enregistrée pour l'instant" />} />}
      </Card>
    </>
  );
}

/* ───────── Paramètres ───────── */
export function Settings({ theme, setTheme, me }) {
  const T = [['light', 'Clair', Sun, ['#f9f9f9', '#ffffff', '#191919']], ['dark', 'Sombre', Moon, ['#0b0b0b', '#141414', '#efefef']], ['auto', 'Automatique', MonitorSmartphone, ['#f9f9f9', '#0b0b0b', '#191919']]];
  return (
    <>
      <PageHead title="Paramètres" sub="Apparence, exports de données et sécurité" />
      <Card title="Apparence" sub="Le choix est mémorisé sur cet appareil" className="adm-mb">
        <div className="adm-grid adm-g3" style={{ padding: '14px 20px 20px' }}>
          {T.map(([k, l, I, c]) => (
            <button key={k} className="adm-theme-card" aria-pressed={theme === k} onClick={() => setTheme(k)}>
              <div className="adm-theme-prev"><i style={{ width: '28%', background: c[1] }} /><i style={{ flex: 1, background: c[0] }} /><i style={{ width: '14%', background: c[2], margin: '12px 10px', borderRadius: 4, flex: 'none' }} /></div>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}><I size={15} /> {l}</span>
              <small className="adm-faint">{k === 'auto' ? "Suit le réglage de votre appareil" : k === 'dark' ? 'Reposant, idéal le soir' : 'Fond clair, très lisible'}</small>
            </button>))}
        </div>
      </Card>
      <div className="adm-grid adm-g2">
        <Card title="Exporter les données" sub="Fichiers CSV, ouvrables dans Excel" pad>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {[['users', 'Utilisateurs'], ['venues', 'Lieux'], ['payments', 'Paiements'], ['reservations', 'Réservations']].map(([k, l]) => <button key={k} className="adm-btn" onClick={() => downloadExport(k)}><Download size={14} /> {l}</button>)}
          </div>
        </Card>
        <Card title="Session et sécurité" pad>
          <div className="adm-kv"><span className="adm-muted">Connecté en tant que</span><b>{me?.first_name} {me?.last_name} (@{me?.username})</b></div>
          <div className="adm-kv"><span className="adm-muted"><ShieldCheck size={13} /> Accès</span><b>Administrateur</b></div>
          <div className="adm-kv"><span className="adm-muted"><Keyboard size={13} /> Recherche rapide</span><b><kbd>Ctrl</kbd> + <kbd>K</kbd></b></div>
          <p className="adm-faint" style={{ fontSize: 12, margin: '10px 0 0' }}>Toutes vos actions sont consignées dans le Journal d'activité.</p>
        </Card>
      </div>
    </>
  );
}