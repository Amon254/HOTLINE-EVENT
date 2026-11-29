"""
Offres et limites — source unique de vérité.

  GESTIONNAIRES (espaces événementiels)        UTILISATEURS (clients)
  free  : gratuit, limité                       client_free : gratuit, limité
  pro   : 10 000 FCFA / mois                    client_pro  : 5 000 FCFA / mois

Le plan gratuit reste toujours disponible. Un abonnement Pro expiré ou en attente
de validation retombe automatiquement sur le plan gratuit du même profil.
None = illimité.
"""
from django.utils import timezone

PLAN_DEFAULTS = {
    'free': dict(
        name='Gratuit', audience='manager', price_monthly=0,
        max_venues=1, max_photos=5, max_videos=0, max_spaces_per_venue=2,
        has_analytics=False, has_priority_listing=False, has_messaging=True,
        max_contacts_per_month=None, max_favorites=None, max_compare=4,
        has_priority_requests=False,
        description="Pour commencer : 1 lieu, 2 salles, 5 photos. Toujours gratuit.",
    ),
    'pro': dict(
        name='Pro Gestionnaire', audience='manager', price_monthly=10000,
        max_venues=999, max_photos=20, max_videos=5, max_spaces_per_venue=999,
        has_analytics=True, has_priority_listing=True, has_messaging=True,
        max_contacts_per_month=None, max_favorites=None, max_compare=4,
        has_priority_requests=False,
        description="Lieux et salles illimités, photos et vidéos étendues, mise en avant et statistiques.",
    ),
    'client_free': dict(
        name='Gratuit', audience='client', price_monthly=0,
        max_venues=0, max_photos=0, max_videos=0, max_spaces_per_venue=0,
        has_analytics=False, has_priority_listing=False, has_messaging=True,
        max_contacts_per_month=3, max_favorites=5, max_compare=2,
        has_priority_requests=False,
        description="Parcourez tous les lieux gratuitement : 3 contacts par mois, 5 favoris, comparaison de 2 lieux.",
    ),
    'client_pro': dict(
        name='Pro Utilisateur', audience='client', price_monthly=5000,
        max_venues=0, max_photos=0, max_videos=0, max_spaces_per_venue=0,
        has_analytics=False, has_priority_listing=False, has_messaging=True,
        max_contacts_per_month=None, max_favorites=None, max_compare=4,
        has_priority_requests=True,
        description="Contacts et favoris illimités, comparaison de 4 lieux, demandes traitées en priorité.",
    ),
}
PRO_SLUGS = ['pro', 'client_pro']


def family_of(user):
    """'client' pour les utilisateurs ; 'manager' pour gestionnaires et administrateurs."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return 'client'
    return 'client' if getattr(user, 'role', 'client') == 'client' else 'manager'


def free_slug(family):
    return 'client_free' if family == 'client' else 'free'


def pro_slug(family):
    return 'client_pro' if family == 'client' else 'pro'


def get_plan(slug):
    from .models import Plan
    plan, _ = Plan.objects.get_or_create(slug=slug, defaults=PLAN_DEFAULTS[slug])
    return plan


def effective_plan(user):
    """Plan réellement appliqué à l'utilisateur à cet instant."""
    family = family_of(user)
    if getattr(user, 'is_authenticated', False):
        if user.is_staff or user.is_superuser or getattr(user, 'role', '') in ('admin', 'agent'):
            return get_plan('pro')                       # l'équipe n'est jamais limitée
        sub = getattr(user, 'subscription', None)
        if sub is not None and sub.is_active and sub.plan.audience == family:
            return sub.plan
    return get_plan(free_slug(family))


def contacts_used_this_month(user):
    from messaging.models import Conversation
    start = timezone.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return Conversation.objects.filter(client=user, created_at__gte=start).count()


def check_contact(user):
    """(autorisé, infos). Compte les nouvelles conversations du mois en cours."""
    plan = effective_plan(user)
    limit = plan.max_contacts_per_month
    used = contacts_used_this_month(user)
    return (limit is None or used < limit), {'limit': limit, 'used': used, 'plan': plan.slug}


def entitlements(user):
    """Ce que l'interface doit savoir : plan, limites et consommation."""
    plan = effective_plan(user)
    authenticated = getattr(user, 'is_authenticated', False)
    return {
        'plan': plan.slug,
        'name': plan.name,
        'audience': plan.audience,
        'is_pro': plan.price_monthly > 0,
        'price_monthly': int(plan.price_monthly),
        'limits': {
            'max_contacts_per_month': plan.max_contacts_per_month,
            'max_favorites': plan.max_favorites,
            'max_compare': plan.max_compare,
            'max_venues': plan.max_venues,
            'max_spaces_per_venue': plan.max_spaces_per_venue,
            'max_photos': plan.max_photos,
            'max_videos': plan.max_videos,
            'priority_requests': plan.has_priority_requests,
            'analytics': plan.has_analytics,
            'priority_listing': plan.has_priority_listing,
        },
        'usage': {
            'contacts_this_month': contacts_used_this_month(user) if authenticated and family_of(user) == 'client' else 0,
        },
    }