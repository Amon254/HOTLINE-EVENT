"""
Ajoute le rôle « Agent de la plateforme » (ajoute des lieux, sans limite, sans accès admin).
Usage : depuis la RACINE du projet ->   python patch_agent.py
Idempotent : on peut le relancer sans risque.
"""
from pathlib import Path

PATCHES = [
 ("backend/accounts/models.py",
  "        ('manager', 'Gestionnaire de lieu'),\n",
  "        ('manager', 'Gestionnaire de lieu'),\n        ('agent', 'Agent de la plateforme'),\n"),
 ("backend/venues/serializers.py",
  "        validated_data['manager'] = self.context['request'].user\n        return super().create(validated_data)",
  "        user = self.context['request'].user\n        validated_data['manager'] = user\n        # Lieux ajoutés par l'équipe de la plateforme : publiés directement\n        if getattr(user, 'role', '') in ('agent', 'admin'):\n            validated_data['status'] = 'active'\n        return super().create(validated_data)"),
 ("backend/reservations/views.py",
  "if user.role == 'manager':",
  "if user.role in ('manager', 'agent'):"),
 ("frontend/src/pages/AddVenuePage.js",
  "user.role !== 'manager'",
  "!['manager', 'agent'].includes(user.role)"),
 ("frontend/src/components/common/Navbar.js",
  "...(user.role === 'manager' ? [{ to: '/ajouter-lieu'",
  "...(['manager', 'agent'].includes(user.role) ? [{ to: '/ajouter-lieu'"),
 ("frontend/src/components/common/Navbar.js",
  "{!isAdmin && !isPro && (",
  "{!isAdmin && user.role !== 'agent' && !isPro && ("),
 ("frontend/src/pages/DashboardPage.js",
  "user?.role === 'manager'",
  "['manager', 'agent'].includes(user?.role)"),
 ("frontend/src/pages/AuthPages.js",
  "user.role === 'manager' ? '/tableau-de-bord'",
  "['manager', 'agent'].includes(user.role) ? '/tableau-de-bord'"),
]
for f, a, b in PATCHES:
    p = Path(f)
    if not p.exists():
        print('INTROUVABLE   :', f); continue
    t = p.read_text(encoding='utf-8')
    if b in t:
        print('déjà à jour   :', f); continue
    if a not in t:
        print('NON TROUVÉ (à me signaler) :', f, '->', a[:50]); continue
    p.write_text(t.replace(a, b, 1), encoding='utf-8'); print('modifié       :', f)