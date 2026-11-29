from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from .models import Plan, Subscription, Payment
from .serializers import PlanSerializer, SubscriptionSerializer, PaymentSerializer
from . import entitlements as ent


class PlanViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PlanSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        for slug in ent.PLAN_DEFAULTS:                # crée les 4 plans s'ils manquent
            ent.get_plan(slug)
        qs = Plan.objects.all().order_by('audience', 'price_monthly')
        audience = self.request.query_params.get('audience')
        return qs.filter(audience=audience) if audience else qs

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def mine(self, request):
        """Limites applicables à l'utilisateur courant (visiteur = plan gratuit utilisateur)."""
        return Response(ent.entitlements(request.user))


class SubscriptionViewSet(viewsets.GenericViewSet):
    permission_classes = [permissions.IsAuthenticated]

    @action(detail=False, methods=['get'])
    def me(self, request):
        """Current user's subscription status."""
        try:
            sub = request.user.subscription
        except Subscription.DoesNotExist:
            # Auto-create the free plan of the user's profile (client or manager)
            free_plan = ent.get_plan(ent.free_slug(ent.family_of(request.user)))
            sub = Subscription.objects.create(user=request.user, plan=free_plan)

        # Auto-expire if needed
        if sub.expires_at and timezone.now() > sub.expires_at and sub.status == 'active':
            sub.status = 'expired'
            sub.save()

        return Response(SubscriptionSerializer(sub).data)


class PaymentViewSet(viewsets.GenericViewSet):
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Payment.objects.filter(user=self.request.user).order_by('-created_at')

    def list(self, request):
        serializer = self.get_serializer(self.get_queryset(), many=True)
        return Response(serializer.data)

    def create(self, request):
        """Submit a payment declaration."""
        serializer = self.get_serializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        payment = serializer.save()

        # Mark subscription as pending until admin confirms
        sub = payment.subscription
        pro_plan = ent.get_plan(ent.pro_slug(ent.family_of(request.user)))
        if sub.plan_id != pro_plan.id:
            sub.plan = pro_plan
            sub.status = 'pending'
            sub.save()

        return Response(serializer.data, status=201)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAdminUser])
    def confirm(self, request, pk=None):
        """Admin confirms a payment."""
        try:
            payment = Payment.objects.get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Paiement introuvable'}, status=404)
        payment.confirm()
        return Response({'status': 'confirmed', 'message': 'Abonnement activé'})

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAdminUser])
    def reject(self, request, pk=None):
        """Admin rejects a payment."""
        try:
            payment = Payment.objects.get(pk=pk)
        except Payment.DoesNotExist:
            return Response({'error': 'Paiement introuvable'}, status=404)
        payment.status = 'rejected'
        payment.admin_note = request.data.get('reason', '')
        payment.save()
        # Revert to free if no other confirmed payments
        sub = payment.subscription
        if not sub.payments.filter(status='confirmed').exists():
            free_plan = ent.get_plan(ent.free_slug(ent.family_of(sub.user)))
            sub.plan = free_plan
            sub.status = 'active'
            sub.expires_at = None
            sub.save()
        return Response({'status': 'rejected'})