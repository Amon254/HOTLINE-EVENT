"""Réinitialisation du mot de passe par lien envoyé par email (valable 30 minutes, à usage unique)."""
import logging
from django.conf import settings
from django.contrib.auth.password_validation import (
    CommonPasswordValidator, NumericPasswordValidator, UserAttributeSimilarityValidator, validate_password)
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db.models import Q
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .login_limit import client_ip
from .models import User

log = logging.getLogger(__name__)
RESET_TTL = 30 * 60
GENERIC = {'detail': "Si un compte correspond, un email contenant un lien de réinitialisation vient d'être envoyé (valable 30 minutes). Pensez à vérifier vos courriers indésirables."}


def _too_many(key, limit, ttl=3600):
    """Compteur simple : vrai si la limite est atteinte."""
    if cache.add(key, 1, ttl):
        return False
    try:
        return cache.incr(key) > limit
    except ValueError:
        cache.set(key, 1, ttl)
        return False


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        ident = str(request.data.get('identifier') or request.data.get('email') or request.data.get('username') or '').strip()[:150]
        if not ident:
            return Response({'detail': 'Indiquez votre identifiant ou votre email.'}, status=400)
        # limites : 5 demandes / heure / IP et 3 / heure / identifiant (la réponse reste identique pour ne rien révéler)
        if _too_many(f'pwreset_ip:{client_ip(request)}', 5) or _too_many(f'pwreset_id:{ident.lower()}', 3):
            return Response(GENERIC)
        users = User.objects.filter(is_active=True).filter(Q(username__iexact=ident) | Q(email__iexact=ident)).exclude(email='')[:3]
        site = getattr(settings, 'SITE_URL', 'http://localhost:3000').rstrip('/')
        for u in users:
            token = default_token_generator.make_token(u)
            uid = urlsafe_base64_encode(force_bytes(u.pk))
            cache.set(f'pwreset_tok:{u.pk}', token, RESET_TTL)          # à usage unique + 30 min
            link = f'{site}/reinitialiser-mot-de-passe?uid={uid}&token={token}'
            body = (f"Bonjour {u.first_name or u.username},\n\n"
                    f"Vous avez demandé à choisir un nouveau mot de passe pour votre compte Event Pro International.\n\n"
                    f"Cliquez sur ce lien (valable 30 minutes) :\n{link}\n\n"
                    f"Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email : votre mot de passe actuel reste inchangé.\n\n"
                    f"— L'équipe Event Pro International")
            try:
                send_mail('Réinitialisation de votre mot de passe — Event Pro International', body,
                          getattr(settings, 'DEFAULT_FROM_EMAIL', None), [u.email], fail_silently=False)
            except Exception:
                log.exception('Envoi du mail de réinitialisation impossible')
        return Response(GENERIC)


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        d = request.data
        bad = Response({'detail': 'Lien invalide ou expiré. Demandez un nouveau lien.', 'code': 'invalid_link'}, status=400)
        if _too_many(f'pwreset_confirm:{client_ip(request)}', 20):
            return Response({'detail': 'Trop de tentatives. Réessayez plus tard.'}, status=429)
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(str(d.get('uid', '')))), is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return bad
        token = str(d.get('token', ''))
        if not token or cache.get(f'pwreset_tok:{user.pk}') != token or not default_token_generator.check_token(user, token):
            return bad
        pw, pw2 = d.get('password') or '', d.get('password2') or ''
        if pw != pw2:
            return Response({'detail': 'Les mots de passe ne correspondent pas.'}, status=400)
        if len(pw) < 8:
            return Response({'detail': 'Le mot de passe doit contenir au moins 8 caractères.'}, status=400)
        try:
            validate_password(pw, user, password_validators=[
                CommonPasswordValidator(), NumericPasswordValidator(), UserAttributeSimilarityValidator()])
        except DjangoValidationError as e:
            return Response({'detail': ' '.join(e.messages)}, status=400)
        user.set_password(pw)
        user.save(update_fields=['password'])
        cache.delete(f'pwreset_tok:{user.pk}')                           # le lien ne sert qu'une fois
        cache.delete(f'login_fail:{client_ip(request)}:{user.username.lower()}')
        return Response({'detail': 'Mot de passe modifié. Vous pouvez vous connecter.'})