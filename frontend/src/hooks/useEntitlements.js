import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown } from 'lucide-react';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

/**
 * Limites du plan de l'utilisateur (gratuit / Pro), côté interface.
 * Le serveur reste l'autorité : ces valeurs servent à afficher les limites et à
 * proposer le Pro au bon moment. Visiteur non connecté = plan gratuit utilisateur.
 */
export const FREE_CLIENT = {
  plan: 'client_free', name: 'Gratuit', audience: 'client', is_pro: false, price_monthly: 0,
  limits: {
    max_contacts_per_month: 3, max_favorites: 5, max_compare: 2,
    max_venues: 0, max_spaces_per_venue: 0, max_photos: 0, max_videos: 0,
    priority_requests: false, analytics: false, priority_listing: false,
  },
  usage: { contacts_this_month: 0 },
};

let cache = null;            // { userId, data }
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function refreshEntitlements(userId) {
  return apiClient.get('/subscriptions/subscription/me/')
    .then(({ data }) => { cache = { userId, data: data.entitlements }; emit(); return data.entitlements; })
    .catch(() => null);
}

export default function useEntitlements() {
  const { user } = useAuth();
  const uid = user ? user.id : null;
  const [, force] = useState(0);

  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);

  useEffect(() => {
    if (!uid) { cache = null; return; }
    if (!cache || cache.userId !== uid) refreshEntitlements(uid);
  }, [uid]);

  const data = uid && cache && cache.userId === uid ? cache.data : FREE_CLIENT;
  return { ...data, loaded: !uid || (!!cache && cache.userId === uid), refresh: () => refreshEntitlements(uid) };
}

/** Message d'incitation : explique la limite et ouvre la page d'abonnement. */
export function showUpgrade(message, navigate) {
  toast.custom((t) => (
    <div style={{
      background: '#111', color: '#fff', borderRadius: 14, padding: '12px 14px', maxWidth: 360,
      display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 10px 30px -10px rgba(0,0,0,.45)',
      opacity: t.visible ? 1 : 0, transition: 'opacity .2s',
    }}>
      <Crown size={20} color="#C9A84C" style={{ flexShrink: 0 }} />
      <span style={{ fontSize: 13, lineHeight: 1.45 }}>{message}</span>
      <button
        onClick={() => { toast.dismiss(t.id); navigate ? navigate('/abonnement') : window.location.assign('/abonnement'); }}
        style={{ background: 'linear-gradient(135deg,#C9A84C,#A07020)', color: '#fff', border: 0, borderRadius: 10, padding: '8px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
      >Voir le Pro</button>
    </div>
  ), { duration: 6000 });
}