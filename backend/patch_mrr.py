"""
Met à jour le tableau de bord admin : compte aussi les abonnés « Pro Utilisateur » (5 000 F)
et calcule le revenu mensuel (MRR) avec le vrai prix de chaque plan.
Usage (depuis la racine du projet) :   python patch_mrr.py
"""
import sys
from pathlib import Path

targets = [p for p in Path('backend').rglob('*.py')
           if '.venv' not in p.parts and 'migrations' not in p.parts and 'pro_subs' in p.read_text(encoding='utf-8', errors='ignore')]
if not targets:
    sys.exit("Fichier du tableau de bord admin introuvable (aucun fichier ne contient « pro_subs »).")

REPL = [
 ("plan__slug__in=['pro', 'client_pro'], status='active').count()", "plan__slug__in=['pro', 'client_pro'], status='active').count()"),
 ("mrr         = int(Subscription.objects.filter(plan__slug__in=['pro', 'client_pro'], status='active').aggregate(t=Sum('plan__price_monthly'))['t'] or 0)",
  "mrr         = int(Subscription.objects.filter(plan__slug__in=['pro', 'client_pro'], status='active').aggregate(t=Sum('plan__price_monthly'))['t'] or 0)"),
 ("started_at__gte=now - timedelta(days=365), plan__slug__in=['pro', 'client_pro'])", "started_at__gte=now - timedelta(days=365), plan__slug__in=['pro', 'client_pro'])"),
 ("""            active_qs = Subscription.objects.filter(
                plan__slug__in=['pro', 'client_pro'], status='active',""", """            active_qs = Subscription.objects.filter(
                plan__slug__in=['pro', 'client_pro'], status='active',"""),
 ("""            ).filter(Q(expires_at__gte=month_start) | Q(expires_at__isnull=True))
            active = active_qs.count()
            month_mrr = int(active_qs.aggregate(t=Sum('plan__price_monthly'))['t'] or 0)""",
  """            ).filter(Q(expires_at__gte=month_start) | Q(expires_at__isnull=True))
            active = active_qs.count()
            month_mrr = int(active_qs.aggregate(t=Sum('plan__price_monthly'))['t'] or 0)"""),
 ("'mrr': month_mrr,", "'mrr': month_mrr,"),
]
for p in targets:
    t = p.read_text(encoding='utf-8'); n = t
    for a, b in REPL:
        n = n.replace(a, b)
    if n != t:
        p.write_text(n, encoding='utf-8'); print('modifié :', p)
    else:
        print('déjà à jour :', p)