"""
Corrige 3 failles de sécurité. Usage : depuis la RACINE du projet ->  python patch_security.py
(idempotent)
 1. Inscription / profil : plus possible de se donner le rôle admin ou agent.
 2. Création de lieu : réservée aux gestionnaires, agents et admins (côté serveur).
 3. Envoi d'images : vérifie que c'est une vraie image (JPG/PNG/WebP, 8 Mo max).
"""
from pathlib import Path

SECURITY_PY = '''"""Contrôles de sécurité partagés."""
from PIL import Image

MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_FORMATS = {'JPEG', 'PNG', 'WEBP', 'GIF'}


def valid_image(f):
    """Vrai si le fichier est une vraie image autorisée et de taille raisonnable."""
    if f.size > MAX_IMAGE_BYTES:
        return False
    try:
        img = Image.open(f)
        ok = img.format in ALLOWED_FORMATS
        img.verify()
    except Exception:
        return False
    finally:
        try:
            f.seek(0)
        except Exception:
            pass
    return ok
'''
sec = Path('backend/accounts/security.py')
if sec.exists() and sec.read_text(encoding='utf-8') == SECURITY_PY:
    print('déjà à jour   :', sec)
else:
    sec.write_text(SECURITY_PY, encoding='utf-8'); print('créé          :', sec)

PATCHES = [
 ("backend/accounts/serializers.py",
  "        read_only_fields = ['id']\n",
  "        read_only_fields = ['id', 'role']\n"),
 ("backend/accounts/serializers.py",
  "    def validate(self, data):\n        if data['password'] != data['password2']:",
  "    def validate_role(self, value):\n        if value not in ('client', 'manager'):\n            raise serializers.ValidationError('Rôle non autorisé.')\n        return value\n\n    def validate(self, data):\n        if data['password'] != data['password2']:"),
 ("backend/venues/views.py",
  "class IsManagerOrReadOnly(permissions.BasePermission):",
  "class CanCreateVenue(permissions.BasePermission):\n    \"\"\"Seuls gestionnaires, agents de la plateforme et admins peuvent créer un lieu.\"\"\"\n    def has_permission(self, request, view):\n        u = request.user\n        return bool(u and u.is_authenticated and (u.is_staff or getattr(u, 'role', '') in ('manager', 'agent', 'admin')))\n\n\nclass IsManagerOrReadOnly(permissions.BasePermission):"),
 ("backend/venues/views.py",
  "        if self.action in ['create']:\n            return [permissions.IsAuthenticated()]",
  "        if self.action in ['create']:\n            return [CanCreateVenue()]"),
 ("backend/venues/views.py",
  "from rest_framework import viewsets, permissions, status\n",
  "from rest_framework import viewsets, permissions, status\nfrom accounts.security import valid_image as _valid_image\n"),
 ("backend/venues/views.py",
  "        image = request.FILES.get('image')\n        if not image:\n            return Response({'error': 'Image requise'}, status=400)",
  "        image = request.FILES.get('image')\n        if not image:\n            return Response({'error': 'Image requise'}, status=400)\n        if not _valid_image(image):\n            return Response({'error': 'Image invalide (JPG, PNG ou WebP, 8 Mo max)'}, status=400)"),
 ("backend/spaces/views.py",
  "from django.db.models import Q\n",
  "from django.db.models import Q\nfrom accounts.security import valid_image as _valid_image\n"),
]
for f, a, b in PATCHES:
    p = Path(f)
    if not p.exists():
        print('INTROUVABLE   :', f); continue
    t = p.read_text(encoding='utf-8')
    if b in t:
        print('déjà à jour   :', f); continue
    if a not in t:
        print('NON TROUVÉ (à me signaler) :', f, '->', a[:60].replace('\n', ' ')); continue
    p.write_text(t.replace(a, b, 1), encoding='utf-8'); print('modifié       :', f)

# spaces : contrôle d'image (la forme exacte du test « image requise » peut varier)
p = Path('backend/spaces/views.py')
if p.exists():
    t = p.read_text(encoding='utf-8')
    if '_valid_image(image)' in t:
        print('déjà à jour   : backend/spaces/views.py (image)')
    elif "image = request.FILES.get('image')\n" in t:
        i = t.index("image = request.FILES.get('image')\n")
        indent = ' ' * (len(t[:i]) - len(t[:i].rstrip(' ')))
        indent = t[t.rfind('\n', 0, i) + 1:i]
        j = i + len("image = request.FILES.get('image')\n")
        k = t.find('\n', t.find('return Response', j))  # fin du « return » qui suit le test image absente
        ins = f"\n{indent}if image and not _valid_image(image):\n{indent}    return Response({{'error': 'Image invalide (JPG, PNG ou WebP, 8 Mo max)'}}, status=400)"
        p.write_text(t[:k] + ins + t[k:], encoding='utf-8'); print('modifié       : backend/spaces/views.py (image)')
    else:
        print('NON TROUVÉ (à me signaler) : backend/spaces/views.py (image)')