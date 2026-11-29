import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Mail, MessageCircle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import apiClient from '../api/client';
import Logo from '../components/common/Logo';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const ADMIN_WHATSAPP = '2250757041368';

function AuthLayout({ title, subtitle, children, switchText, switchLink, switchLabel }) {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Link to="/" aria-label="Event Pro International — accueil" style={{ display: 'inline-flex', marginBottom: 24 }}>
            <Logo height={56} />
          </Link>
          <h1 style={{ fontSize: '1.6rem', marginBottom: 6 }}>{title}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{subtitle}</p>
        </div>
        <div style={{ background: 'var(--white)', borderRadius: 'var(--radius-xl)', padding: '32px 36px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)' }}>
          {children}
        </div>
        <p style={{ textAlign: 'center', fontSize: 14, color: 'var(--text-secondary)', marginTop: 20 }}>
          {switchText} <Link to={switchLink} style={{ color: 'var(--brand-green)', fontWeight: 600 }}>{switchLabel}</Link>
        </p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tooMany, setTooMany] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(form.username, form.password);
      toast.success(`Bienvenue, ${user.first_name || user.username} !`);
      navigate(['manager', 'agent'].includes(user.role) ? '/tableau-de-bord' : '/lieux');
    } catch (err) {
      if (err?.response?.status === 429) { setTooMany(true); }
      else { toast.error('Identifiants incorrects'); }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Connexion" subtitle="Connectez-vous à votre compte"
      switchText="Pas encore de compte ?" switchLink="/inscription" switchLabel="S'inscrire gratuitement">
      {tooMany && (
        <div role="alert" style={{ border: '1.5px solid #E0B24A', background: '#FFF8E6', borderRadius: 12, padding: 16, marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700, marginBottom: 6 }}><ShieldAlert size={18} color="#B7791F" /> Trop d'échecs de connexion</div>
          <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Pour protéger votre compte, choisissez un nouveau mot de passe. Votre compte n'est pas bloqué.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={`/mot-de-passe-oublie?id=${encodeURIComponent(form.username)}`} className="btn btn-primary btn-sm"><Mail size={14} /> Recevoir un lien par email</Link>
            <a href={`https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent('Bonjour, je n\'arrive plus à me connecter à Event Pro International (identifiant : ' + form.username + ').')}`} target="_blank" rel="noreferrer" className="btn btn-sm"><MessageCircle size={14} /> Contacter l'administrateur</a>
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label">Nom d'utilisateur</label>
          <input className="input" placeholder="Votre identifiant"
            value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} required />
        </div>
        <div className="form-group" style={{ position: 'relative' }}>
          <label className="form-label">Mot de passe</label>
          <input className="input" type={showPwd ? 'text' : 'password'} placeholder="Votre mot de passe"
            style={{ paddingRight: 44 }}
            value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          <button type="button" onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: 12, bottom: 10, background: 'none', border: 'none', cursor: 'pointer' }}>
            {showPwd ? <EyeOff size={16} color="var(--text-muted)" /> : <Eye size={16} color="var(--text-muted)" />}
          </button>
        </div>
        <div style={{ textAlign: 'right', marginTop: -6, marginBottom: 6 }}>
          <Link to="/mot-de-passe-oublie" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Mot de passe oublié ?</Link>
        </div>
        <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} disabled={loading}>
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: '', email: '', first_name: '', last_name: '',
    password: '', password2: '', role: 'client', phone: '', city: 'Abidjan'
  });
  const [loading, setLoading] = useState(false);
  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.password2) { toast.error('Les mots de passe ne correspondent pas'); return; }
    setLoading(true);
    try {
      const user = await register(form);
      toast.success(`Compte créé ! Bienvenue ${user.first_name} !`);
      navigate('/lieux');
    } catch (err) {
      const errors = err.response?.data;
      if (errors) {
        Object.values(errors).flat().forEach(msg => toast.error(msg));
      } else {
        toast.error('Erreur lors de l\'inscription');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Créer un compte" subtitle="Rejoignez la communauté EventHotline"
      switchText="Déjà un compte ?" switchLink="/connexion" switchLabel="Se connecter">
      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Prénom</label>
            <input className="input" placeholder="Kouassi" value={form.first_name} onChange={e => upd('first_name', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Nom</label>
            <input className="input" placeholder="Amenan" value={form.last_name} onChange={e => upd('last_name', e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Nom d'utilisateur</label>
          <input className="input" placeholder="kouassi_a" value={form.username} onChange={e => upd('username', e.target.value)} required />
        </div>
        <div className="form-group">
          <label className="form-label">Email</label>
          <input className="input" type="email" placeholder="vous@email.com" value={form.email} onChange={e => upd('email', e.target.value)} required />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Téléphone</label>
            <input className="input" placeholder="+225 07 XX XX XX" value={form.phone} onChange={e => upd('phone', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Ville</label>
            <select className="input" value={form.city} onChange={e => upd('city', e.target.value)}>
              {['Abidjan', 'Bouaké', 'Daloa', 'San-Pédro', 'Yamoussoukro'].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Je suis</label>
          <div style={{ display: 'flex', gap: 10 }}>
            {[{ value: 'client', label: '👤 Organisateur' }, { value: 'manager', label: '🏛️ Gestionnaire de lieu' }].map(({ value, label }) => (
              <button key={value} type="button" onClick={() => upd('role', value)} style={{
                flex: 1, padding: '10px 16px', borderRadius: 'var(--radius-sm)',
                border: `2px solid ${form.role === value ? 'var(--brand-green)' : 'var(--border)'}`,
                background: form.role === value ? '#E8F5EE' : 'var(--white)',
                color: form.role === value ? 'var(--brand-green)' : 'var(--text-secondary)',
                fontWeight: form.role === value ? 600 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s'
              }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Mot de passe</label>
            <input className="input" type="password" placeholder="8 caractères min." value={form.password} onChange={e => upd('password', e.target.value)} required minLength={8} />
          </div>
          <div className="form-group">
            <label className="form-label">Confirmer</label>
            <input className="input" type="password" placeholder="Répétez" value={form.password2} onChange={e => upd('password2', e.target.value)} required />
          </div>
        </div>
        <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={loading}>
          {loading ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
    </AuthLayout>
  );
}


/* ───────── Mot de passe oublié : demande du lien ───────── */
export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const [ident, setIdent] = useState(params.get('id') || '');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try { await apiClient.post('/auth/password-reset/', { identifier: ident }); setSent(true); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Une erreur est survenue, réessayez.'); }
    finally { setLoading(false); }
  };

  return (
    <AuthLayout title="Mot de passe oublié" subtitle="Nous vous envoyons un lien pour en choisir un nouveau"
      switchText="Vous vous souvenez de votre mot de passe ?" switchLink="/connexion" switchLabel="Se connecter">
      {sent ? (
        <div role="status" style={{ textAlign: 'center' }}>
          <CheckCircle2 size={40} color="#1F9D3A" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 8px' }}>Vérifiez vos emails</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.55 }}>
            Si un compte correspond, un lien de réinitialisation vient d'être envoyé. Il est valable 30 minutes. Pensez à regarder dans vos courriers indésirables.
          </p>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="form-group">
            <label className="form-label">Identifiant ou email</label>
            <input className="input" placeholder="Votre identifiant ou votre email" value={ident} onChange={(e) => setIdent(e.target.value)} required autoFocus />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
            {loading ? 'Envoi…' : 'Recevoir le lien par email'}
          </button>
        </form>
      )}
      <div style={{ borderTop: '1px solid var(--border)', marginTop: 22, paddingTop: 16, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
        Plus d'accès à votre email ?{' '}
        <a href={`https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent('Bonjour, je souhaite réinitialiser mon mot de passe Event Pro International (identifiant : ' + ident + ').')}`} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>
          Contacter l'administrateur
        </a>
      </div>
    </AuthLayout>
  );
}

/* ───────── Choix du nouveau mot de passe (lien reçu par email) ───────── */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expired, setExpired] = useState(false);
  const uid = params.get('uid'), token = params.get('token');

  const submit = async (e) => {
    e.preventDefault();
    if (pw !== pw2) { toast.error('Les mots de passe ne correspondent pas.'); return; }
    setLoading(true);
    try {
      await apiClient.post('/auth/password-reset/confirm/', { uid, token, password: pw, password2: pw2 });
      toast.success('Mot de passe modifié. Connectez-vous.');
      navigate('/connexion');
    } catch (err) {
      if (err?.response?.data?.code === 'invalid_link') setExpired(true);
      else toast.error(err?.response?.data?.detail || 'Une erreur est survenue, réessayez.');
    } finally { setLoading(false); }
  };

  if (!uid || !token || expired) {
    return (
      <AuthLayout title="Lien invalide" subtitle="Ce lien a expiré ou a déjà été utilisé"
        switchText="Besoin d'aide ?" switchLink="/connexion" switchLabel="Retour à la connexion">
        <Link to="/mot-de-passe-oublie" className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center' }}>Demander un nouveau lien</Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Nouveau mot de passe" subtitle="Choisissez un mot de passe d'au moins 8 caractères"
      switchText="Vous y êtes arrivé ?" switchLink="/connexion" switchLabel="Se connecter">
      <form onSubmit={submit}>
        <div className="form-group" style={{ position: 'relative' }}>
          <label className="form-label">Nouveau mot de passe</label>
          <input className="input" type={show ? 'text' : 'password'} minLength={8} style={{ paddingRight: 44 }} value={pw} onChange={(e) => setPw(e.target.value)} required autoFocus />
          <button type="button" aria-label="Afficher le mot de passe" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 12, bottom: 10, background: 'none', border: 'none', cursor: 'pointer' }}>
            {show ? <EyeOff size={16} color="var(--text-muted)" /> : <Eye size={16} color="var(--text-muted)" />}
          </button>
        </div>
        <div className="form-group">
          <label className="form-label">Confirmer le mot de passe</label>
          <input className="input" type={show ? 'text' : 'password'} minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} required />
        </div>
        <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} disabled={loading}>
          {loading ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
        </button>
      </form>
    </AuthLayout>
  );
}