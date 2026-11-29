"""
Crée / met à jour les 4 plans (gratuit et Pro, pour gestionnaires et utilisateurs).
Relançable sans risque :   cd backend && python seed_plans.py
"""
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from subscriptions.models import Plan
from subscriptions.entitlements import PLAN_DEFAULTS

for slug, values in PLAN_DEFAULTS.items():
    plan, created = Plan.objects.update_or_create(slug=slug, defaults=values)
    print(("créé    " if created else "mis à jour"), f"{slug:12} {plan.name:18} {int(plan.price_monthly):>6} FCFA/mois")