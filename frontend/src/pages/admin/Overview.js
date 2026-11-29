import React from 'react';
import { Users, Building2, Wallet, CalendarCheck, CreditCard, Clock, UserPlus, MessageSquare, ArrowRight, Download, RefreshCw, Crown } from 'lucide-react';
import { PageHead, Card, Stat, useApi, fmt, fmtF, ago, LineChart, BarChart, Donut, HBars, SERIES, Skeleton, Empty } from './ui';

const METHODS = { wave: 'Wave', orange_money: 'Orange Money', mtn_money: 'MTN Money', moov_money: 'Moov Money' };
const ROLES = { client: 'Utilisateurs', manager: 'Gestionnaires', admin: 'Admins' };
const FEED_ICON = { user: UserPlus, venue: Building2, payment: CreditCard, reservation: CalendarCheck };

export function Overview({ stats, onRefresh, go, me }) {
  const { data: ch } = useApi('/admin-panel/charts/');
  if (!stats) return <Skeleton rows={6} />;
  const s = stats;
  const todos = [
    { n: s.subscriptions.pending_payments, label: 'paiements à valider', icon: CreditCard, tab: 'payments', f: 'pending' },
    { n: s.venues.pending, label: 'lieux à approuver', icon: Building2, tab: 'venues', f: 'pending' },
    { n: s.reservations.pending, label: 'réservations en attente', icon: Clock, tab: 'reservations', f: 'pending' },
    { n: s.messaging.priority, label: 'conversations prioritaires', icon: MessageSquare, tab: 'messages' },
  ];
  const open = todos.filter((t) => t.n > 0);
  const roles = [
    { label: 'Utilisateurs', value: s.users.clients },
    { label: 'Gestionnaires', value: s.users.managers },
    { label: 'Agents', value: s.users.agents || 0 },
    { label: 'Admins', value: Math.max(0, s.users.total - s.users.clients - s.users.managers - (s.users.agents || 0)) },
  ].filter((r) => r.value > 0);
  const name = me?.first_name || me?.username || '';
  return (
    <>
      <PageHead title={`Bonjour${name ? ' ' + name : ''} 👋`} sub={new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        <button className="adm-btn" onClick={onRefresh}><RefreshCw size={14} /> Actualiser</button>
      </PageHead>

      <Card title="À traiter" sub={open.length ? 'Actions en attente de votre validation' : 'Tout est à jour 🎉'} className="adm-mb">
        <div className="adm-grid adm-g4" style={{ padding: '14px 20px 18px' }}>
          {(open.length ? open : todos.slice(0, 1)).map((t) => (
            <button key={t.tab} className="adm-todo" onClick={() => go(t.tab, t.f)}>
              <t.icon size={20} style={{ color: t.n ? 'var(--warn)' : 'var(--ink-3)' }} />
              <b className="adm-num">{t.n}</b><span style={{ flex: 1, color: 'var(--ink-2)' }}>{t.label}</span><ArrowRight size={15} className="adm-faint" />
            </button>
          ))}
        </div>
      </Card>

      <div className="adm-grid adm-g4 adm-mb">
        <Stat icon={Users} label="Utilisateurs" value={fmt(s.users.total)} delta={s.users.growth} sub={`+${s.users.new_week} cette semaine`} onClick={() => go('users')} />
        <Stat icon={Building2} label="Lieux actifs" value={fmt(s.venues.active)} sub={`${s.venues.pending} en attente · ${s.venues.total} au total`} onClick={() => go('venues')} />
        <Stat icon={Wallet} label="Revenu mensuel récurrent" value={fmt(s.subscriptions.mrr)} unit="F" sub={`Pro : ${s.subscriptions.pro_clients} utilisateur(s) · ${s.subscriptions.pro_managers} gestionnaire(s)`} onClick={() => go('payments')} />
        <Stat icon={CalendarCheck} label="Réservations" value={fmt(s.reservations.total)} sub={`${s.reservations.confirmed} confirmées · ${fmt(s.reservations.revenue)} F`} onClick={() => go('reservations')} />
      </div>

      <div className="adm-grid adm-g-21 adm-mb">
        <Card title="Revenus des abonnements" sub="Paiements confirmés, 12 derniers mois">
          {ch ? <BarChart data={ch.revenue_by_month} labelKey="month" valueKey="total" labels={['Revenus']} money /> : <Skeleton rows={3} />}
        </Card>
        <Card title="Répartition des comptes" sub={`${s.users.active} actifs · ${s.users.suspended} suspendus`}>
          <Donut items={roles} center={s.users.total} />
        </Card>
      </div>

      <div className="adm-grid adm-g2">
        <Card title="Activité récente" sub="Dernières inscriptions, lieux, paiements et demandes">
          {s.recent?.length ? (
            <ul className="adm-feed">
              {s.recent.slice(0, 8).map((e, i) => {
                const I = FEED_ICON[e.type] || Clock;
                return <li key={i}><span className="adm-feed-ico"><I size={15} /></span><div style={{ flex: 1 }}>{e.text}<br /><small>{ago(e.at)}</small></div></li>;
              })}
            </ul>
          ) : <Empty text="Aucune activité" />}
        </Card>
        <Card title="Lieux les plus consultés" sub="Nombre de vues">
          {ch ? <HBars items={(ch.top_venues || []).slice(0, 6).map((v) => ({ label: v.name, sub: v.city, value: v.views_count }))} /> : <Skeleton rows={4} />}
        </Card>
      </div>
    </>
  );
}

export function Analytics() {
  const { data: ch, loading } = useApi('/admin-panel/charts/');
  if (loading || !ch) return <><PageHead title="Statistiques" /><Skeleton rows={6} /></>;
  const lastMrr = ch.mrr_by_month?.[ch.mrr_by_month.length - 1];
  return (
    <>
      <PageHead title="Statistiques" sub="Évolution de la plateforme sur 12 mois">
        {lastMrr && <span className="adm-badge gold"><Crown size={12} /> MRR actuel : {fmtF(lastMrr.mrr)}</span>}
      </PageHead>
      <div className="adm-grid adm-g2 adm-mb">
        <Card title="Revenu mensuel récurrent" sub="Somme des prix des abonnements actifs">
          <LineChart data={ch.mrr_by_month} labelKey="label" series={[{ key: 'mrr', label: 'MRR', color: SERIES[0] }]} money />
        </Card>
        <Card title="Abonnés Pro" sub="Utilisateurs et gestionnaires cumulés">
          <LineChart data={ch.mrr_by_month} labelKey="label" series={[{ key: 'subscribers', label: 'Abonnés Pro', color: SERIES[1] }]} />
        </Card>
      </div>
      <div className="adm-grid adm-g2 adm-mb">
        <Card title="Inscriptions" sub="Nouveaux comptes par mois">
          <LineChart data={ch.users_by_month} labelKey="month" series={[{ key: 'total', label: 'Total', color: SERIES[0] }, { key: 'clients', label: 'Utilisateurs', color: SERIES[1] }, { key: 'managers', label: 'Gestionnaires', color: SERIES[2] }]} />
        </Card>
        <Card title="Réservations" sub="Demandes et confirmations par mois">
          <BarChart data={ch.res_by_month} labelKey="month" valueKey="total" secondKey="confirmed" labels={['Demandes', 'Confirmées']} />
        </Card>
      </div>
      <div className="adm-grid adm-g3">
        <Card title="Lieux par catégorie"><Donut items={(ch.venues_by_cat || []).map((c) => ({ label: c.name, value: c.total }))} /></Card>
        <Card title="Moyens de paiement" sub="Paiements confirmés"><HBars items={(ch.payments_by_method || []).map((m) => ({ label: METHODS[m.method] || m.method, value: m.total, sub: fmtF(m.amount) }))} color={SERIES[2]} /></Card>
        <Card title="Types d'événements"><HBars items={(ch.res_by_type || []).map((t) => ({ label: t.type || '—', value: t.total }))} color={SERIES[3]} /></Card>
      </div>
    </>
  );
}