"""Admin API views — accessible uniquement aux is_staff/is_superuser."""
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions
from django.db.models import Count, Sum, Q
from django.utils import timezone
from datetime import timedelta

from accounts.models import User
from venues.models import Venue, VenueCategory
from reservations.models import Reservation
from reviews.models import Review
from subscriptions.models import Subscription, Payment, Plan, AdminLog
from subscriptions.entitlements import family_of, free_slug, pro_slug, get_plan, PRO_SLUGS
from messaging.models import Conversation, Message


class IsAdminStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and (request.user.is_staff or request.user.role == 'admin')


VERBS = {'POST': 'Création / action', 'PATCH': 'Modification', 'PUT': 'Modification', 'DELETE': 'Suppression'}
RESOURCES = {'users': 'utilisateur', 'venues': 'lieu', 'payments': 'paiement', 'reservations': 'réservation',
             'reviews': 'avis', 'categories': 'catégorie', 'plans': 'plan'}
SENSITIVE = {'password', 'new_password'}


class AdminAPIView(APIView):
    """Vue de base de l'administration : accès réservé + journalisation automatique."""
    permission_classes = [IsAdminStaff]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        try:
            if request.method in VERBS and response.status_code < 400 and request.user.is_authenticated:
                self._log(request)
        except Exception:  # le journal ne doit jamais casser une action
            pass
        return response

    def _log(self, request):
        from subscriptions.models import AdminLog
        parts = [p for p in request.path.strip('/').split('/') if p]
        i = parts.index('admin-panel') if 'admin-panel' in parts else -1
        rest = parts[i + 1:] if i >= 0 else parts
        resource = rest[0] if rest else ''
        target = rest[1] if len(rest) > 1 and rest[1].isdigit() else ''
        sub = rest[2] if len(rest) > 2 else (rest[1] if len(rest) > 1 and not rest[1].isdigit() else '')
        data = request.data if hasattr(request.data, 'items') else {}
        keys = [k for k in data.keys() if k not in SENSITIVE]
        detail = ', '.join(f"{k}={str(data[k])[:40]}" for k in keys[:6])
        label = RESOURCES.get(resource, resource)
        action = f"{VERBS[request.method]} · {label}" + (f" · {sub}" if sub else '')
        AdminLog.objects.create(
            actor=request.user, actor_name=request.user.get_full_name() or request.user.username,
            action=action[:200], resource=resource, target_id=target, detail=detail[:500],
            ip=(request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() or request.META.get('REMOTE_ADDR') or None),
        )


class AdminStatsView(AdminAPIView):

    def get(self, request):
        now = timezone.now()
        month_ago = now - timedelta(days=30)
        week_ago  = now - timedelta(days=7)

        # Users
        total_users    = User.objects.count()
        new_users_week = User.objects.filter(date_joined__gte=week_ago).count()
        managers       = User.objects.filter(role='manager').count()
        clients        = User.objects.filter(role='client').count()
        agents         = User.objects.filter(role='agent').count()

        # Venues
        total_venues   = Venue.objects.count()
        active_venues  = Venue.objects.filter(status='active').count()
        pending_venues = Venue.objects.filter(status='pending').count()

        # Reservations
        total_res      = Reservation.objects.count()
        pending_res    = Reservation.objects.filter(status='pending').count()
        confirmed_res  = Reservation.objects.filter(status='confirmed').count()
        revenue        = Reservation.objects.filter(status='confirmed').aggregate(t=Sum('total_price'))['t'] or 0

        # Subscriptions
        active_pro  = Subscription.objects.filter(plan__slug__in=PRO_SLUGS, status='active').exclude(expires_at__lt=now)
        pro_subs    = active_pro.count()
        pro_managers = active_pro.filter(plan__slug='pro').count()
        pro_clients  = active_pro.filter(plan__slug='client_pro').count()
        pending_pay = Payment.objects.filter(status='pending').count()
        mrr         = int(active_pro.aggregate(t=Sum('plan__price_monthly'))['t'] or 0)
        collected   = int(Payment.objects.filter(status='confirmed').aggregate(t=Sum('amount'))['t'] or 0)
        collected_month = int(Payment.objects.filter(status='confirmed', created_at__gte=month_ago).aggregate(t=Sum('amount'))['t'] or 0)

        # Messages
        total_conv  = Conversation.objects.count()
        total_msgs  = Message.objects.count()
        new_msgs    = Message.objects.filter(created_at__gte=week_ago).count()

        # Monthly growth (users)
        prev_month  = now - timedelta(days=60)
        users_this  = User.objects.filter(date_joined__gte=month_ago).count()
        users_prev  = User.objects.filter(date_joined__gte=prev_month, date_joined__lt=month_ago).count()
        growth      = round(((users_this - users_prev) / max(users_prev, 1)) * 100, 1)

        return Response({
            'users':         { 'active': User.objects.filter(is_active=True).count(), 'suspended': User.objects.filter(is_active=False).count(), 'total': total_users, 'new_week': new_users_week, 'managers': managers, 'agents': agents, 'clients': clients, 'growth': growth },
            'venues':        { 'total': total_venues, 'active': active_venues, 'pending': pending_venues },
            'reservations':  { 'total': total_res, 'pending': pending_res, 'confirmed': confirmed_res, 'revenue': int(revenue) },
            'subscriptions': { 'pro_managers': pro_managers, 'pro_clients': pro_clients, 'collected': collected, 'collected_month': collected_month, 'pro_active': pro_subs, 'pending_payments': pending_pay, 'mrr': mrr },
            'reviews':       { 'total': Review.objects.count() },
            'recent':        recent_activity(),
            'messaging':     { 'priority': Conversation.objects.filter(is_priority=True).count(), 'conversations': total_conv, 'messages': total_msgs, 'new_week': new_msgs },
        })


class AdminUsersView(AdminAPIView):

    def get(self, request):
        qs = User.objects.annotate(
            venues_count=Count('venues', distinct=True),
            reservations_count=Count('reservations', distinct=True),
        ).order_by('-date_joined')

        role   = request.query_params.get('role')
        search = request.query_params.get('search')
        if role:   qs = qs.filter(role=role)
        if search: qs = qs.filter(Q(username__icontains=search)|Q(email__icontains=search)|Q(first_name__icontains=search)|Q(last_name__icontains=search))

        data = []
        for u in qs[:1000]:
            sub = getattr(u, 'subscription', None)
            data.append({
                'id': u.id, 'username': u.username, 'email': u.email,
                'first_name': u.first_name, 'last_name': u.last_name,
                'role': u.role, 'city': u.city, 'phone': u.phone,
                'is_active': u.is_active, 'date_joined': u.date_joined, 'last_login': u.last_login,
                'venues_count': u.venues_count,
                'reservations_count': u.reservations_count,
                'subscription': {
                    'plan': sub.plan.name if sub else 'Gratuit', 'slug': sub.plan.slug if sub else '',
                    'status': sub.status if sub else '—',
                    'is_active': sub.is_active if sub else False,
                    'expires_at': sub.expires_at if sub else None,
                } if sub else {'plan': 'Gratuit', 'slug': '', 'status': 'free', 'is_active': True, 'expires_at': None},
            })
        return Response(data)

    def post(self, request, user_id=None, action=None):
        """POST users/ -> créer ; POST users/<id>/<action>/ -> password | grant_pro | revoke_pro"""
        if user_id is None:
            d = request.data
            username, password = (d.get('username') or '').strip(), d.get('password') or ''
            if not username or len(password) < 6:
                return Response({'error': 'Identifiant et mot de passe (6 caractères min.) requis'}, status=400)
            if User.objects.filter(username__iexact=username).exists():
                return Response({'error': 'Identifiant déjà utilisé'}, status=400)
            role = d.get('role', 'client')
            if role not in ('client', 'manager', 'agent', 'admin'):
                return Response({'error': 'Rôle invalide'}, status=400)
            u = User(username=username, email=d.get('email', ''), first_name=d.get('first_name', ''),
                     last_name=d.get('last_name', ''), phone=d.get('phone', ''), city=d.get('city', ''), role=role)
            u.is_staff = role == 'admin'
            u.set_password(password)
            u.save()
            return Response({'success': True, 'id': u.id}, status=201)
        try:
            u = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({'error': 'Utilisateur introuvable'}, status=404)
        if action == 'password':
            pw = request.data.get('password') or ''
            if len(pw) < 6:
                return Response({'error': 'Mot de passe trop court (6 min.)'}, status=400)
            u.set_password(pw); u.save()
            return Response({'success': True})
        if action == 'grant_pro':
            try:
                months = max(1, min(int(request.data.get('months', 1)), 36))
            except (TypeError, ValueError):
                return Response({'error': 'Durée invalide'}, status=400)
            pro = get_plan(pro_slug(family_of(u)))
            sub, _ = Subscription.objects.get_or_create(user=u, defaults={'plan': pro})
            sub.plan = pro
            sub.extend(months=months)
            return Response({'success': True})
        if action == 'revoke_pro':
            sub = getattr(u, 'subscription', None)
            if sub:
                sub.plan = get_plan(free_slug(family_of(u))); sub.status = 'active'; sub.expires_at = None; sub.save()
            return Response({'success': True})
        return Response({'error': 'Action inconnue'}, status=400)

    def patch(self, request, user_id):
        try:
            u = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({'error': 'Utilisateur introuvable'}, status=404)
        d = request.data
        if u.pk == request.user.pk and (d.get('is_active') is False or ('role' in d and d['role'] != 'admin')):
            return Response({'error': 'Vous ne pouvez pas vous suspendre ni changer votre propre rôle'}, status=400)
        if 'role' in d:
            if d['role'] not in ('client', 'manager', 'agent', 'admin'):
                return Response({'error': 'Rôle invalide'}, status=400)
            u.role = d['role']
            u.is_staff = d['role'] == 'admin' or u.is_superuser
        for f in ['is_active', 'first_name', 'last_name', 'email', 'phone', 'city']:
            if f in d:
                setattr(u, f, d[f])
        u.save()
        return Response({'success': True})

    def delete(self, request, user_id):
        if user_id == request.user.pk:
            return Response({'error': 'Vous ne pouvez pas supprimer votre propre compte'}, status=400)
        deleted, _ = User.objects.filter(pk=user_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminVenuesView(AdminAPIView):

    def get(self, request):
        qs = Venue.objects.select_related('manager', 'category').annotate(
            res_count=Count('reservations', distinct=True),
            rev_count=Count('reviews', distinct=True),
        ).order_by('-created_at')

        status = request.query_params.get('status')
        search = request.query_params.get('search')
        if status: qs = qs.filter(status=status)
        if search: qs = qs.filter(Q(name__icontains=search)|Q(city__icontains=search)|Q(district__icontains=search))

        data = [{
            'id': v.id, 'name': v.name, 'slug': v.slug,
            'status': v.status, 'is_featured': v.is_featured,
            'city': v.city, 'district': v.district,
            'price_per_day': int(v.price_per_day),
            'capacity_max': v.capacity_max,
            'views_count': v.views_count,
            'res_count': v.res_count,
            'rev_count': v.rev_count,
            'average_rating': v.average_rating,
            'category': v.category.name if v.category else '—',
            'manager': f"{v.manager.first_name} {v.manager.last_name}".strip() or v.manager.username,
            'manager_id': v.manager_id,
            'created_at': v.created_at,
        } for v in qs[:200]]
        return Response(data)

    def patch(self, request, venue_id):
        try:
            v = Venue.objects.get(pk=venue_id)
        except Venue.DoesNotExist:
            return Response({'error': 'Lieu introuvable'}, status=404)
        d = request.data
        for field in ['status', 'is_featured', 'name', 'city', 'district', 'address', 'description',
                      'short_description', 'price_per_day', 'price_per_hour', 'capacity_min', 'capacity_max']:
            if field in d:
                setattr(v, field, d[field] if d[field] != '' or field in ('name', 'city', 'district', 'address', 'description', 'short_description') else None)
        if 'category' in d:
            v.category = VenueCategory.objects.filter(pk=d['category']).first()
        if 'manager_id' in d:
            m = User.objects.filter(pk=d['manager_id']).first()
            if m:
                v.manager = m
        v.save()
        return Response({'success': True})

    def delete(self, request, venue_id):
        deleted, _ = Venue.objects.filter(pk=venue_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminPaymentsView(AdminAPIView):

    def get(self, request):
        qs = Payment.objects.select_related('user', 'subscription__plan').order_by('-created_at')
        status = request.query_params.get('status')
        if status: qs = qs.filter(status=status)

        data = [{
            'id': p.id,
            'user': f"{p.user.first_name} {p.user.last_name}".strip() or p.user.username,
            'user_email': p.user.email, 'user_phone': p.user.phone,
            'amount': int(p.amount), 'method': p.method,
            'method_label': p.get_method_display(),
            'months': p.months,
            'transaction_id': p.transaction_id,
            'sender_phone': p.sender_phone,
            'screenshot': f'/api/admin-panel/payments/{p.id}/screenshot/' if p.screenshot else None,
            'status': p.status,
            'status_label': p.get_status_display(),
            'created_at': p.created_at,
            'confirmed_at': p.confirmed_at,
            'admin_note': p.admin_note,
        } for p in qs[:200]]
        return Response(data)

    def post(self, request, payment_id, action):
        try:
            p = Payment.objects.get(pk=payment_id)
        except Payment.DoesNotExist:
            return Response({'error': 'Paiement introuvable'}, status=404)

        if action == 'confirm':
            p.confirm()
            return Response({'success': True, 'message': f"Abonnement activé pour {p.user.username}"})
        elif action == 'reject':
            p.status = 'rejected'
            p.admin_note = request.data.get('reason', '')
            p.save()
            sub = p.subscription
            if not sub.payments.filter(status='confirmed').exists():
                free = get_plan(free_slug(family_of(p.user)))
                sub.plan = free; sub.status = 'active'; sub.expires_at = None; sub.save()
            return Response({'success': True})
        return Response({'error': 'Action inconnue'}, status=400)


    def delete(self, request, payment_id, action=None):
        deleted, _ = Payment.objects.filter(pk=payment_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminReservationsView(AdminAPIView):

    def get(self, request):
        qs = Reservation.objects.select_related('venue', 'client').order_by('-created_at')
        status = request.query_params.get('status')
        if status: qs = qs.filter(status=status)

        data = [{
            'id': r.id,
            'venue': r.venue.name, 'venue_slug': r.venue.slug,
            'client': f"{r.client.first_name} {r.client.last_name}".strip() or r.client.username,
            'client_email': r.client.email,
            'event_date': r.event_date, 'event_type': r.event_type,
            'guests_count': r.guests_count,
            'total_price': int(r.total_price),
            'status': r.status, 'created_at': r.created_at,
        } for r in qs[:200]]
        return Response(data)


    def patch(self, request, res_id):
        try:
            r = Reservation.objects.get(pk=res_id)
        except Reservation.DoesNotExist:
            return Response({'error': 'Réservation introuvable'}, status=404)
        st = request.data.get('status')
        if st not in ('pending', 'confirmed', 'cancelled', 'completed'):
            return Response({'error': 'Statut invalide'}, status=400)
        r.status = st
        if 'manager_note' in request.data:
            r.manager_note = request.data['manager_note']
        r.save()
        return Response({'success': True})

    def delete(self, request, res_id):
        deleted, _ = Reservation.objects.filter(pk=res_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminReviewsView(AdminAPIView):

    def get(self, request):
        qs = Review.objects.select_related('venue', 'author').order_by('-created_at')[:300]
        return Response([{
            'id': r.id, 'venue': r.venue.name, 'venue_slug': r.venue.slug,
            'author': r.author.get_full_name() or r.author.username,
            'rating': r.rating, 'title': r.title, 'comment': r.comment, 'created_at': r.created_at,
        } for r in qs])

    def delete(self, request, review_id):
        deleted, _ = Review.objects.filter(pk=review_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminCategoriesView(AdminAPIView):

    def get(self, request):
        return Response([{'id': c.id, 'name': c.name, 'icon': c.icon, 'slug': c.slug,
                          'venues_count': c.venues.count()} for c in VenueCategory.objects.all().order_by('name')])

    def post(self, request):
        from django.utils.text import slugify
        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'error': 'Nom requis'}, status=400)
        slug = slugify(name) or 'categorie'
        base, i = slug, 2
        while VenueCategory.objects.filter(slug=slug).exists():
            slug = f'{base}-{i}'; i += 1
        c = VenueCategory.objects.create(name=name, icon=request.data.get('icon') or 'building', slug=slug)
        return Response({'success': True, 'id': c.id}, status=201)

    def patch(self, request, cat_id):
        c = VenueCategory.objects.filter(pk=cat_id).first()
        if not c:
            return Response({'error': 'Catégorie introuvable'}, status=404)
        for f in ('name', 'icon'):
            if request.data.get(f):
                setattr(c, f, request.data[f])
        c.save()
        return Response({'success': True})

    def delete(self, request, cat_id):
        deleted, _ = VenueCategory.objects.filter(pk=cat_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminPlansView(AdminAPIView):
    FIELDS = ['name', 'price_monthly', 'max_venues', 'max_photos', 'max_videos', 'max_spaces_per_venue',
              'max_contacts_per_month', 'max_favorites', 'max_compare',
              'has_analytics', 'has_priority_listing', 'has_messaging', 'has_priority_requests', 'description']
    NULLABLE = ('max_contacts_per_month', 'max_favorites')

    def get(self, request):
        for slug in ('free', 'pro', 'client_free', 'client_pro'):
            get_plan(slug)
        return Response([{**{f: getattr(p, f) for f in self.FIELDS}, 'id': p.id, 'slug': p.slug, 'audience': p.audience,
                          'price_monthly': int(p.price_monthly),
                          'subscribers': p.subscriptions.count()} for p in Plan.objects.all()])

    def patch(self, request, plan_id):
        p = Plan.objects.filter(pk=plan_id).first()
        if not p:
            return Response({'error': 'Plan introuvable'}, status=404)
        for f in self.FIELDS:
            if f in request.data:
                v = request.data[f]
                if f in self.NULLABLE and (v in ('', None)):
                    v = None
                setattr(p, f, v)
        p.save()
        return Response({'success': True})


class AdminChartsView(AdminAPIView):

    def get(self, request):
        from django.db.models.functions import TruncMonth, TruncWeek
        from django.db.models import Count, Sum
        from datetime import timedelta

        now = timezone.now()

        # ── Inscriptions par mois (12 derniers mois)
        users_by_month = (
            User.objects
            .filter(date_joined__gte=now - timedelta(days=365))
            .annotate(month=TruncMonth('date_joined'))
            .values('month')
            .annotate(total=Count('id'), managers=Count('id', filter=Q(role='manager')), clients=Count('id', filter=Q(role='client')))
            .order_by('month')
        )

        # ── Abonnements Pro par mois
        subs_by_month = (
            Subscription.objects
            .filter(started_at__gte=now - timedelta(days=365), plan__slug__in=PRO_SLUGS)
            .annotate(month=TruncMonth('started_at'))
            .values('month')
            .annotate(total=Count('id'))
            .order_by('month')
        )

        # ── Revenus paiements confirmés par mois
        revenue_by_month = (
            Payment.objects
            .filter(status='confirmed', created_at__gte=now - timedelta(days=365))
            .annotate(month=TruncMonth('created_at'))
            .values('month')
            .annotate(total=Sum('amount'), count=Count('id'))
            .order_by('month')
        )

        # ── Réservations par mois
        res_by_month = (
            Reservation.objects
            .filter(created_at__gte=now - timedelta(days=365))
            .annotate(month=TruncMonth('created_at'))
            .values('month')
            .annotate(total=Count('id'), confirmed=Count('id', filter=Q(status='confirmed')))
            .order_by('month')
        )

        # ── Lieux par catégorie
        venues_by_cat = (
            Venue.objects.filter(status='active')
            .values('category__name')
            .annotate(total=Count('id'))
            .order_by('-total')
        )

        # ── Répartition méthodes de paiement
        payments_by_method = (
            Payment.objects.filter(status='confirmed')
            .values('method')
            .annotate(total=Count('id'), amount=Sum('amount'))
            .order_by('-total')
        )

        # ── Top lieux par vues
        top_venues = (
            Venue.objects.filter(status='active')
            .order_by('-views_count')[:10]
            .values('name', 'views_count', 'city', 'district')
        )

        # ── Répartition utilisateurs par rôle
        users_by_role = (
            User.objects.values('role')
            .annotate(total=Count('id'))
        )

        # ── Réservations par type d'événement
        res_by_type = (
            Reservation.objects.values('event_type')
            .annotate(total=Count('id'))
            .order_by('-total')[:8]
        )

        # ── MRR sur 12 mois (abonnés pro actifs par mois)
        mrr_by_month = []
        for i in range(11, -1, -1):
            month_start = (now.replace(day=1) - timedelta(days=i*30)).replace(day=1)
            month_end = (month_start + timedelta(days=32)).replace(day=1)
            active_qs = Subscription.objects.filter(
                plan__slug__in=PRO_SLUGS, status='active',
                started_at__lt=month_end,
            ).filter(Q(expires_at__gte=month_start) | Q(expires_at__isnull=True))
            active = active_qs.count()
            month_mrr = int(active_qs.aggregate(t=Sum('plan__price_monthly'))['t'] or 0)
            mrr_by_month.append({
                'month': month_start.strftime('%Y-%m'),
                'label': month_start.strftime('%b %Y'),
                'mrr': month_mrr,
                'subscribers': active,
            })

        def fmt_month(m):
            import calendar
            MONTHS_FR = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc']
            return MONTHS_FR[m.month - 1] + ' ' + str(m.year)

        return Response({
            'users_by_month': [{'month': fmt_month(x['month']), 'total': x['total'], 'managers': x['managers'], 'clients': x['clients']} for x in users_by_month],
            'subs_by_month':  [{'month': fmt_month(x['month']), 'total': x['total']} for x in subs_by_month],
            'revenue_by_month': [{'month': fmt_month(x['month']), 'total': int(x['total']), 'count': x['count']} for x in revenue_by_month],
            'res_by_month':   [{'month': fmt_month(x['month']), 'total': x['total'], 'confirmed': x['confirmed']} for x in res_by_month],
            'venues_by_cat':  [{'name': x['category__name'] or 'Sans catégorie', 'total': x['total']} for x in venues_by_cat],
            'payments_by_method': [{'method': x['method'], 'total': x['total'], 'amount': int(x['amount'])} for x in payments_by_method],
            'top_venues':     list(top_venues),
            'users_by_role':  [{'role': x['role'], 'total': x['total']} for x in users_by_role],
            'res_by_type':    [{'type': x['event_type'], 'total': x['total']} for x in res_by_type],
            'mrr_by_month':   mrr_by_month,
        })


# ═════════════════════════ Nouveautés du tableau de bord ═════════════════════════

def _name(u):
    return (f"{u.first_name} {u.last_name}".strip() or u.username) if u else '—'


def recent_activity(limit=12):
    """Flux d'activité récent : inscriptions, lieux, paiements, réservations."""
    ev = []
    for u in User.objects.order_by('-date_joined')[:6]:
        ev.append({'type': 'user', 'text': f"{_name(u)} a rejoint la plateforme ({u.get_role_display() if hasattr(u, 'get_role_display') else u.role})", 'at': u.date_joined})
    for v in Venue.objects.select_related('manager').order_by('-created_at')[:6]:
        ev.append({'type': 'venue', 'text': f"Lieu « {v.name} » ajouté par {_name(v.manager)}", 'at': v.created_at})
    for p in Payment.objects.select_related('user').order_by('-created_at')[:6]:
        ev.append({'type': 'payment', 'text': f"Paiement {p.get_method_display()} de {int(p.amount):,} F ({p.get_status_display().lower()}) — {_name(p.user)}".replace(',', ' '), 'at': p.created_at})
    for r in Reservation.objects.select_related('venue', 'client').order_by('-created_at')[:6]:
        ev.append({'type': 'reservation', 'text': f"Demande de {_name(r.client)} pour « {r.venue.name} »", 'at': r.created_at})
    ev.sort(key=lambda e: e['at'], reverse=True)
    return ev[:limit]


class AdminUsersBulkView(AdminAPIView):
    """POST users/bulk/  {ids:[...], action:'activate'|'deactivate'|'delete'}"""

    def post(self, request):
        ids = [int(i) for i in (request.data.get('ids') or []) if str(i).isdigit()]
        action = request.data.get('action')
        if not ids or action not in ('activate', 'deactivate', 'delete'):
            return Response({'error': 'Sélection ou action invalide'}, status=400)
        ids = [i for i in ids if i != request.user.pk]  # jamais soi-même
        qs = User.objects.filter(pk__in=ids)
        if action == 'delete':
            n = qs.exclude(is_superuser=True).delete()[0]
        else:
            n = qs.exclude(is_superuser=True).update(is_active=(action == 'activate'))
        return Response({'success': True, 'count': n})


class AdminConversationsView(AdminAPIView):
    """Supervision des conversations (lecture) ; DELETE pour modérer."""

    def get(self, request):
        cid = request.query_params.get('id')
        if cid:
            c = Conversation.objects.filter(pk=cid).select_related('venue', 'client', 'manager').first()
            if not c:
                return Response({'error': 'Introuvable'}, status=404)
            return Response({'id': c.id, 'venue': c.venue.name, 'client': _name(c.client), 'manager': _name(c.manager),
                             'messages': [{'id': m.id, 'sender': _name(m.sender), 'is_client': m.sender_id == c.client_id,
                                           'body': m.body, 'created_at': m.created_at} for m in c.messages.select_related('sender')[:300]]})
        qs = Conversation.objects.select_related('venue', 'client', 'manager').annotate(n=Count('messages')).order_by('-updated_at')[:300]
        out = []
        for c in qs:
            last = c.last_message
            out.append({'id': c.id, 'venue': c.venue.name, 'client': _name(c.client), 'manager': _name(c.manager),
                        'is_priority': c.is_priority, 'messages': c.n,
                        'last': (last.body[:90] if last else ''), 'updated_at': c.updated_at})
        return Response(out)

    def delete(self, request, conv_id):
        deleted, _ = Conversation.objects.filter(pk=conv_id).delete()
        return Response({'success': bool(deleted)}, status=200 if deleted else 404)


class AdminLogsView(AdminAPIView):
    def get(self, request):
        qs = AdminLog.objects.all()
        res = request.query_params.get('resource')
        q = request.query_params.get('search')
        if res: qs = qs.filter(resource=res)
        if q: qs = qs.filter(Q(actor_name__icontains=q) | Q(action__icontains=q) | Q(detail__icontains=q))
        return Response([{'id': l.id, 'actor': l.actor_name, 'action': l.action, 'resource': l.resource,
                          'target_id': l.target_id, 'detail': l.detail, 'ip': l.ip, 'created_at': l.created_at} for l in qs[:500]])


class AdminExportView(AdminAPIView):
    """GET export/<kind>/ → CSV (ouvrable dans Excel)."""
    KINDS = {
        'users': ('Utilisateurs', ['ID', 'Identifiant', 'Nom', 'Email', 'Téléphone', 'Ville', 'Rôle', 'Actif', 'Inscrit le', 'Dernière connexion']),
        'venues': ('Lieux', ['ID', 'Nom', 'Ville', 'Quartier', 'Catégorie', 'Gestionnaire', 'Statut', 'Vedette', 'Prix/jour', 'Capacité max', 'Vues']),
        'payments': ('Paiements', ['ID', 'Utilisateur', 'Montant', 'Méthode', 'Mois', 'Transaction', 'Téléphone', 'Statut', 'Date']),
        'reservations': ('Réservations', ['ID', 'Lieu', 'Client', 'Date événement', 'Type', 'Invités', 'Total', 'Statut', 'Créée le']),
    }

    def get(self, request, kind):
        import csv
        from django.http import HttpResponse
        if kind not in self.KINDS:
            return Response({'error': 'Export inconnu'}, status=404)
        title, header = self.KINDS[kind]
        if kind == 'users':
            rows = [[u.id, u.username, _name(u), u.email, u.phone, u.city, u.role, 'oui' if u.is_active else 'non', u.date_joined.date(), u.last_login.date() if u.last_login else '']
                    for u in User.objects.order_by('-date_joined')]
        elif kind == 'venues':
            rows = [[v.id, v.name, v.city, v.district, v.category.name if v.category else '', _name(v.manager), v.status, 'oui' if v.is_featured else 'non', int(v.price_per_day), v.capacity_max, v.views_count]
                    for v in Venue.objects.select_related('category', 'manager').order_by('-created_at')]
        elif kind == 'payments':
            rows = [[p.id, _name(p.user), int(p.amount), p.get_method_display(), p.months, p.transaction_id, p.sender_phone, p.get_status_display(), p.created_at.date()]
                    for p in Payment.objects.select_related('user').order_by('-created_at')]
        else:
            rows = [[r.id, r.venue.name, _name(r.client), r.event_date, r.event_type, r.guests_count, int(r.total_price), r.status, r.created_at.date()]
                    for r in Reservation.objects.select_related('venue', 'client').order_by('-created_at')]
        resp = HttpResponse(content_type='text/csv; charset=utf-8')
        resp['Content-Disposition'] = f'attachment; filename="{kind}-{timezone.now():%Y%m%d}.csv"'
        resp.write('﻿')  # BOM : accents corrects dans Excel
        w = csv.writer(resp, delimiter=';')
        w.writerow(header); w.writerows(rows)
        return resp


class AdminSearchView(AdminAPIView):
    """Recherche globale (barre du haut) : utilisateurs, lieux, paiements."""

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        if len(q) < 2:
            return Response([])
        out = []
        for u in User.objects.filter(Q(username__icontains=q) | Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q))[:5]:
            out.append({'type': 'users', 'id': u.id, 'title': _name(u), 'sub': u.email or u.username})
        for v in Venue.objects.filter(Q(name__icontains=q) | Q(city__icontains=q))[:5]:
            out.append({'type': 'venues', 'id': v.id, 'title': v.name, 'sub': f"{v.city} · {v.status}"})
        for p in Payment.objects.select_related('user').filter(Q(transaction_id__icontains=q) | Q(sender_phone__icontains=q))[:3]:
            out.append({'type': 'payments', 'id': p.id, 'title': f"Paiement {int(p.amount)} F", 'sub': f"{_name(p.user)} · {p.transaction_id}"})
        return Response(out)


class AdminPaymentScreenshotView(AdminAPIView):
    """Sert la preuve de paiement (stockage privé) aux seuls administrateurs."""

    def get(self, request, payment_id):
        import mimetypes
        from django.http import FileResponse, Http404
        p = Payment.objects.filter(pk=payment_id).first()
        if not p or not p.screenshot:
            raise Http404()
        ctype = mimetypes.guess_type(p.screenshot.name)[0] or 'application/octet-stream'
        if not ctype.startswith('image/'):
            raise Http404()
        resp = FileResponse(p.screenshot.open('rb'), content_type=ctype)
        resp['X-Content-Type-Options'] = 'nosniff'
        resp['Cache-Control'] = 'private, no-store'
        return resp