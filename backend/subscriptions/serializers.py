from rest_framework import serializers
from .models import Plan, Subscription, Payment
from . import entitlements as ent


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = '__all__'


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)
    is_active = serializers.ReadOnlyField()
    days_remaining = serializers.ReadOnlyField()
    entitlements = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = ['id', 'plan', 'status', 'is_active', 'days_remaining',
                  'started_at', 'expires_at', 'auto_renew', 'entitlements']

    def get_entitlements(self, obj):
        return ent.entitlements(obj.user)


class PaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source='get_method_display', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Payment
        fields = ['id', 'amount', 'method', 'method_label', 'months',
                  'transaction_id', 'sender_phone', 'screenshot',
                  'status', 'status_label', 'created_at', 'confirmed_at', 'admin_note']
        read_only_fields = ['amount', 'status', 'confirmed_at', 'admin_note']  # le montant est calculé côté serveur
        extra_kwargs = {'screenshot': {'write_only': True}}  # preuve privée : jamais exposée par l'API publique

    def create(self, validated_data):
        user = self.context['request'].user
        family = ent.family_of(user)             # le prix dépend du profil, jamais du client
        sub, _ = Subscription.objects.get_or_create(
            user=user,
            defaults={'plan': ent.get_plan(ent.free_slug(family))}
        )
        pro_plan = ent.get_plan(ent.pro_slug(family))
        validated_data['user'] = user
        validated_data['subscription'] = sub
        validated_data['amount'] = pro_plan.price_monthly * validated_data.get('months', 1)
        return super().create(validated_data)