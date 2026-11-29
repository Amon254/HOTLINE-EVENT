"""Connexion limitée : 5 échecs maximum par identifiant et par adresse IP, puis blocage 15 minutes."""
from django.core.cache import cache
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.views import TokenObtainPairView

MAX_FAILS = 5            # échecs autorisés pour un même identifiant depuis une même IP
MAX_FAILS_IP = 25        # échecs autorisés depuis une même IP, tous identifiants confondus
WINDOW = 15 * 60         # durée du blocage (secondes)


def client_ip(request):
    fwd = request.META.get('HTTP_X_FORWARDED_FOR', '')
    return (fwd.split(',')[0].strip() or request.META.get('REMOTE_ADDR') or 'inconnue')


def _keys(request):
    ip = client_ip(request)
    user = str(request.data.get('username', '')).strip().lower()[:80]
    return f'login_fail:{ip}:{user}', f'login_fail_ip:{ip}'


def _bump(key):
    if cache.add(key, 1, WINDOW):
        return 1
    try:
        return cache.incr(key)
    except ValueError:
        cache.set(key, 1, WINDOW)
        return 1


class LimitedTokenObtainPairView(TokenObtainPairView):
    def post(self, request, *args, **kwargs):
        k_user, k_ip = _keys(request)
        if (cache.get(k_user, 0) >= MAX_FAILS) or (cache.get(k_ip, 0) >= MAX_FAILS_IP):
            return Response({'detail': 'Trop de tentatives de connexion. Réessayez dans 15 minutes.', 'code': 'too_many_attempts'}, status=429)
        try:
            resp = super().post(request, *args, **kwargs)
        except (AuthenticationFailed, InvalidToken, ValidationError, TokenError):
            # identifiants incorrects : on compte l'échec, puis on laisse DRF répondre 401
            left = MAX_FAILS - _bump(k_user)
            _bump(k_ip)
            if left <= 0:
                return Response({'detail': 'Trop de tentatives de connexion. Réessayez dans 15 minutes.', 'code': 'too_many_attempts'}, status=429)
            raise
        if resp.status_code == 200:
            cache.delete(k_user)
        return resp