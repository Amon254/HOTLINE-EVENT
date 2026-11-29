import React, { useState, useMemo } from 'react';
import { Check, X as XIcon, Download, Trash2, Image as ImageIcon, Pencil, Crown, Users as UsersIcon, Wallet, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '../../api/client';
import { PageHead, Card, Stat, DataTable, StatusBadge, Badge, Chips, Modal, Field, Switch, Skeleton, useApi, useConfirm, act, fmt, fmtF, fmtDtTime, downloadExport, Empty } from './ui';

const METHOD = { wave: 'Wave', orange_money: 'Orange Money', mtn_money: 'MTN Money', moov_money: 'Moov Money' };

/* ───────── Paiements ───────── */
export function Payments({ jump, onChanged }) {
  const { data, loading, reload } = useApi('/admin-panel/payments/');
  const [st, setSt] = useState(jump?.f || '');
  const [rej, setRej] = useState(null); const [reason, setReason] = useState('');
  const [shot, setShot] = useState(null);
  const openShot = async (url) => {
    try { const r = await apiClient.get(url.replace(/^\/api/, ''), { responseType: 'blob' }); setShot(URL.createObjectURL(r.data)); }
    catch (e) { toast.error('Capture introuvable'); }
  };
  const [confirm, host] = useConfirm();
  const all = data || [];
  const rows = useMemo(() => all.filter((p) => !st || p.status === st), [all, st]);
  const done = () => { reload(); onChanged?.(); };
  const pend = all.filter((p) => p.status === 'pending');
  const conf = all.filter((p) => p.status === 'confirmed');
  const monthAgo = Date.now() - 30 * 864e5;

  const columns = [
    { key: 'user', label: 'Payeur', render: (p) => <div className="adm-cell-main"><div><b>{p.user}</b><small>{p.user_email || p.user_phone}</small></div></div> },
    { key: 'amount', label: 'Montant', align: 'right', render: (p) => <div><b className="adm-num">{fmtF(p.amount)}</b><small className="adm-faint" style={{ display: 'block' }}>{p.months} mois</small></div> },
    { key: 'method_label', label: 'Moyen', render: (p) => <Badge>{p.method_label || METHOD[p.method]}</Badge> },
    { key: 'transaction_id', label: 'Transaction', render: (p) => <div style={{ fontSize: 12.5 }}><b>{p.transaction_id || '—'}</b><div className="adm-faint">{p.sender_phone}</div></div> },
    { key: 'screenshot', label: 'Preuve', sortable: false, render: (p) => p.screenshot ? <button className="adm-btn sm" onClick={() => openShot(p.screenshot)}><ImageIcon size={13} /> Voir</button> : <span className="adm-faint">—</span> },
    { key: 'status', label: 'Statut', render: (p) => <div><StatusBadge kind="payment" value={p.status} />{p.admin_note && p.status === 'rejected' && <small className="adm-faint adm-trunc" style={{ display: 'block' }} title={p.admin_note}>{p.admin_note}</small>}</div> },
    { key: 'created_at', label: 'Date', render: (p) => <span className="adm-muted">{fmtDtTime(p.created_at)}</span> },
    { key: 'a', label: '', sortable: false, align: 'right', render: (p) => (
      <div className="adm-row-actions">
        {p.status === 'pending' && <>
          <button className="adm-btn sm good" onClick={async () => { if (await act(() => apiClient.post(`/admin-panel/payments/${p.id}/confirm/`, {}), 'Abonnement activé')) done(); }}><Check size={13} /> Valider</button>
          <button className="adm-btn sm danger" onClick={() => { setRej(p.id); setReason(''); }}><XIcon size={13} /> Rejeter</button></>}
        <button className="adm-btn sm ghost" aria-label="Supprimer" onClick={async () => { if (await confirm({ title: 'Supprimer le paiement', text: 'Cette ligne sera effacée de l’historique.', danger: true, confirmLabel: 'Supprimer' }) && await act(() => apiClient.delete(`/admin-panel/payments/${p.id}/`), 'Supprimé')) done(); }}><Trash2 size={13} /></button>
      </div>) },
  ];
  return (
    <>
      <PageHead title="Paiements" sub="Validation manuelle des paiements mobile money">
        <button className="adm-btn" onClick={() => downloadExport('payments')}><Download size={14} /> Exporter</button>
      </PageHead>
      <div className="adm-grid adm-g3 adm-mb">
        <Stat icon={Clock} label="À valider" value={pend.length} sub={fmtF(pend.reduce((a, p) => a + p.amount, 0))} />
        <Stat icon={Wallet} label="Encaissé (30 jours)" value={fmt(conf.filter((p) => new Date(p.created_at) > monthAgo).reduce((a, p) => a + p.amount, 0))} unit="F" />
        <Stat icon={Crown} label="Encaissé au total" value={fmt(conf.reduce((a, p) => a + p.amount, 0))} unit="F" sub={`${conf.length} paiements confirmés`} />
      </div>
      <Card>
        <div className="adm-toolbar"><Chips value={st} onChange={setSt} options={[['', 'Tous', all.length], ['pending', 'En attente', pend.length], ['confirmed', 'Confirmés', conf.length], ['rejected', 'Rejetés', all.filter((p) => p.status === 'rejected').length]]} /></div>
        {loading ? <Skeleton /> : <DataTable rows={rows} columns={columns} initialSort={{ key: 'created_at', dir: 'desc' }} empty={<Empty text="Aucun paiement" />} />}
      </Card>
      {rej && (
        <Modal title="Rejeter le paiement" onClose={() => setRej(null)}>
          <Field label="Motif (visible dans l'historique)"><textarea className="adm-textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : transaction introuvable, montant incorrect…" /></Field>
          <div className="adm-modal-foot"><button className="adm-btn" onClick={() => setRej(null)}>Annuler</button>
            <button className="adm-btn danger" onClick={async () => { if (await act(() => apiClient.post(`/admin-panel/payments/${rej}/reject/`, { reason }), 'Paiement rejeté')) { setRej(null); done(); } }}>Rejeter</button></div>
        </Modal>
      )}
      {shot && <Modal title="Preuve de paiement" onClose={() => { URL.revokeObjectURL(shot); setShot(null); }} wide><img src={shot} alt="Capture du paiement" style={{ maxWidth: '100%', borderRadius: 10, marginTop: 10 }} /></Modal>}
      {host}
    </>
  );
}

/* ───────── Plans ───────── */
const LIM = (v) => (v == null ? 'Illimité' : v >= 999 ? 'Illimité' : v);

export function Plans() {
  const { data, loading, reload } = useApi('/admin-panel/plans/');
  const [edit, setEdit] = useState(null);
  const plans = data || [];
  if (loading) return <><PageHead title="Plans et tarifs" /><Skeleton rows={4} /></>;
  const group = (aud, title, sub) => (
    <>
      <h3 style={{ margin: '4px 0 12px', fontSize: 15 }}>{title} <span className="adm-faint" style={{ fontWeight: 400, fontSize: 13 }}>— {sub}</span></h3>
      <div className="adm-grid adm-g2 adm-mb">
        {plans.filter((p) => p.audience === aud).sort((a, b) => a.price_monthly - b.price_monthly).map((p) => {
          const pro = p.price_monthly > 0;
          const rows = aud === 'manager'
            ? [['Lieux', LIM(p.max_venues)], ['Salles par lieu', LIM(p.max_spaces_per_venue)], ['Photos', LIM(p.max_photos)], ['Vidéos', p.max_videos], ['Statistiques', p.has_analytics ? 'Oui' : 'Non'], ['Mise en avant', p.has_priority_listing ? 'Oui' : 'Non']]
            : [['Contacts / mois', LIM(p.max_contacts_per_month)], ['Favoris', LIM(p.max_favorites)], ['Comparaison', `${p.max_compare} lieux`], ['Demandes prioritaires', p.has_priority_requests ? 'Oui' : 'Non']];
          return (
            <section key={p.id} className={`adm-card adm-plan-card ${pro ? 'pro' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: 16 }}>{p.name}</b>{pro ? <Badge tone="gold"><Crown size={11} /> Payant</Badge> : <Badge>Gratuit</Badge>}
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: -1, margin: '4px 0 8px' }} className="adm-num">{fmt(p.price_monthly)} <small style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)' }}>F / mois</small></div>
              {rows.map(([k, v]) => <div key={k} className="adm-kv"><span className="adm-muted">{k}</span><b>{v}</b></div>)}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <span className="adm-muted"><UsersIcon size={13} /> {p.subscribers} abonné(s)</span>
                <button className="adm-btn sm" onClick={() => setEdit(p)}><Pencil size={13} /> Modifier</button>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
  return (
    <>
      <PageHead title="Plans et tarifs" sub="Modifiez les prix et les limites : les changements s'appliquent immédiatement" />
      {group('client', 'Utilisateurs', 'clients qui cherchent un lieu')}
      {group('manager', 'Gestionnaires', 'propriétaires de lieux')}
      {edit && <PlanModal plan={edit} onClose={() => setEdit(null)} onDone={reload} />}
    </>
  );
}

function PlanModal({ plan, onClose, onDone }) {
  const [f, setF] = useState({ ...plan });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'number' ? e.target.value : e.target.value }));
  const num = (k, label, opt) => <div><Field label={label}><input className="adm-input" type="number" min="0" value={f[k] ?? ''} placeholder={opt ? 'Illimité' : ''} onChange={set(k)} /></Field></div>;
  const sw = (k, label) => <label className="adm-check" style={{ margin: '12px 0 0', justifyContent: 'space-between', width: '100%' }}><span>{label}</span><Switch checked={f[k]} label={label} onChange={(v) => setF((x) => ({ ...x, [k]: v }))} /></label>;
  const save = async () => {
    const body = { name: f.name, description: f.description, price_monthly: +f.price_monthly || 0 };
    const keys = plan.audience === 'client' ? ['max_contacts_per_month', 'max_favorites', 'max_compare'] : ['max_venues', 'max_spaces_per_venue', 'max_photos', 'max_videos'];
    keys.forEach((k) => { body[k] = f[k] === '' || f[k] == null ? (k === 'max_contacts_per_month' || k === 'max_favorites' ? '' : 0) : +f[k]; });
    (plan.audience === 'client' ? ['has_priority_requests'] : ['has_analytics', 'has_priority_listing']).forEach((k) => { body[k] = !!f[k]; });
    if (await act(() => apiClient.patch(`/admin-panel/plans/${plan.id}/`, body), 'Plan mis à jour')) { onDone(); onClose(); }
  };
  return (
    <Modal title={`Modifier — ${plan.name}`} onClose={onClose}>
      <div className="adm-row"><div><Field label="Nom"><input className="adm-input" value={f.name} onChange={set('name')} /></Field></div>{num('price_monthly', 'Prix mensuel (F)')}</div>
      <Field label="Description"><textarea className="adm-textarea" value={f.description || ''} onChange={set('description')} /></Field>
      {plan.audience === 'client' ? (
        <><div className="adm-row">{num('max_contacts_per_month', 'Contacts / mois (vide = illimité)', true)}{num('max_favorites', 'Favoris (vide = illimité)', true)}</div>
          <div className="adm-row">{num('max_compare', 'Lieux comparables')}<div /></div>{sw('has_priority_requests', 'Demandes traitées en priorité')}</>
      ) : (
        <><div className="adm-row">{num('max_venues', 'Lieux max.')}{num('max_spaces_per_venue', 'Salles par lieu')}</div>
          <div className="adm-row">{num('max_photos', 'Photos max.')}{num('max_videos', 'Vidéos max.')}</div>
          {sw('has_analytics', 'Statistiques détaillées')}{sw('has_priority_listing', 'Mise en avant (vedette)')}</>
      )}
      <p className="adm-faint" style={{ fontSize: 12, marginTop: 14 }}>Astuce : mettre 999 comme limite équivaut à « illimité » pour les lieux et salles.</p>
      <div className="adm-modal-foot"><button className="adm-btn" onClick={onClose}>Annuler</button><button className="adm-btn primary" onClick={save}>Enregistrer</button></div>
    </Modal>
  );
}