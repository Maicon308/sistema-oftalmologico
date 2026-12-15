from datetime import timedelta
from decimal import Decimal, InvalidOperation
from django.utils import timezone
from rest_framework import serializers
from .models import (
    Patient,
    Appointment,
    Encounter,
    Exam,
    Prescription,
    Surgery,
    Charge,
    FollowUp,
    Clinic,
    AuditEvent,
)


def validate_refraction(value):
    if not isinstance(value, dict) or set(value) - {"od", "oe"}:
        raise serializers.ValidationError("Informe refração por olho: od e oe.")
    bounds = {
        "sphere": (-40, 40),
        "cylinder": (-20, 20),
        "axis": (0, 180),
        "addition": (0, 6),
        "prism": (0, 40),
        "dnp": (10, 50),
    }
    for eye in value.values():
        if not isinstance(eye, dict) or set(eye) - set(bounds) - {
            "base",
            "acuity",
            "near_acuity",
            "uncorrected_acuity",
        }:
            raise serializers.ValidationError("Campos de refração inválidos.")
        for key, val in eye.items():
            if key in bounds and val not in ("", None):
                try:
                    n = Decimal(str(val))
                    low, high = bounds[key]
                    if not n.is_finite() or not low <= n <= high:
                        raise ValueError
                except (InvalidOperation, ValueError, TypeError):
                    raise serializers.ValidationError(f"Valor inválido para {key}.")
            elif key not in bounds and (not isinstance(val, str) or len(val) > 40):
                raise serializers.ValidationError(f"Valor inválido para {key}.")
    return value


class ScopedSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source="patient.name", read_only=True)

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        if request and hasattr(request.user, "membership"):
            for field in fields.values():
                if (
                    isinstance(field, serializers.PrimaryKeyRelatedField)
                    and field.queryset is not None
                ):
                    if any(f.name == "clinic" for f in field.queryset.model._meta.fields):
                        field.queryset = field.queryset.filter(
                            clinic=request.user.membership.clinic
                        )
        return fields

    class Meta:
        fields = "__all__"
        read_only_fields = ["id", "clinic", "created_at", "updated_at", "author"]


class PatientSerializer(ScopedSerializer):
    patient_name = None

    class Meta(ScopedSerializer.Meta):
        model = Patient

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        if (
            request
            and hasattr(request.user, "membership")
            and request.user.membership.role == "reception"
        ):
            for field in ["allergies", "medications", "ocular_history", "tags"]:
                fields.pop(field, None)
        return fields

    def validate_birth_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("A data de nascimento não pode estar no futuro.")
        return value

    def validate_tags(self, value):
        if (
            not isinstance(value, list)
            or len(value) > 20
            or any(not isinstance(v, str) or len(v) > 60 for v in value)
        ):
            raise serializers.ValidationError("Informe uma lista de até 20 marcadores.")
        return value


class AppointmentSerializer(ScopedSerializer):
    insurance = serializers.CharField(source="patient.insurance", read_only=True)

    class Meta(ScopedSerializer.Meta):
        model = Appointment

    def validate(self, data):
        current = self.instance
        start = data.get("starts_at", getattr(current, "starts_at", None))
        duration = data.get("duration", getattr(current, "duration", 30))
        status = data.get("status", getattr(current, "status", "confirmed"))
        if status == "cancelled":
            return data
        clinic = self.context["request"].user.membership.clinic
        end = start + timedelta(minutes=duration)
        others = Appointment.objects.filter(
            clinic=clinic, starts_at__lt=end, starts_at__gt=start - timedelta(hours=4)
        ).exclude(status="cancelled")
        if current:
            others = others.exclude(pk=current.pk)
        if any(a.starts_at + timedelta(minutes=a.duration) > start for a in others):
            raise serializers.ValidationError(
                {"starts_at": "Já existe um atendimento neste intervalo da agenda médica."}
            )
        return data


class EncounterSerializer(ScopedSerializer):
    author_name = serializers.CharField(source="author.first_name", read_only=True)

    class Meta(ScopedSerializer.Meta):
        model = Encounter

    def validate_refraction(self, value):
        return validate_refraction(value)

    def validate_drawing(self, value):
        if not isinstance(value, list) or len(value) > 300:
            raise serializers.ValidationError("Desenho inválido ou muito grande.")
        for stroke in value:
            if not isinstance(stroke, list) or len(stroke) > 3000:
                raise serializers.ValidationError("Traço inválido.")
            for point in stroke:
                if (
                    not isinstance(point, list)
                    or len(point) != 2
                    or any(type(v) not in (int, float) or not 0 <= v <= 600 for v in point)
                ):
                    raise serializers.ValidationError("Coordenadas inválidas.")
        return value

    def validate(self, data):
        if self.instance and self.instance.status == "final":
            raise serializers.ValidationError(
                "Registro finalizado é imutável. Crie uma nova evolução."
            )
        appointment = data.get("appointment", getattr(self.instance, "appointment", None))
        patient = data.get("patient", getattr(self.instance, "patient", None))
        if appointment and appointment.patient_id != patient.id:
            raise serializers.ValidationError("O agendamento pertence a outro paciente.")
        if data.get("status") == "final" and not (
            data.get("assessment", getattr(self.instance, "assessment", ""))
            and data.get("plan", getattr(self.instance, "plan", ""))
        ):
            raise serializers.ValidationError("Preencha avaliação e conduta para finalizar.")
        return data


class ExamSerializer(ScopedSerializer):
    image_url = serializers.SerializerMethodField()
    image = serializers.ImageField(write_only=True, required=False)

    class Meta(ScopedSerializer.Meta):
        model = Exam

    def get_image_url(self, obj):
        return f"/api/exams/{obj.pk}/image/" if obj.image else None

    def validate_image(self, value):
        if value.size > 10 * 1024 * 1024 or value.image.format not in {"PNG", "JPEG", "WEBP"}:
            raise serializers.ValidationError("Envie PNG, JPEG ou WebP de até 10 MB.")
        if value.image.width * value.image.height > 40_000_000:
            raise serializers.ValidationError("Imagem excede 40 megapixels.")
        return value


class PrescriptionSerializer(ScopedSerializer):
    class Meta(ScopedSerializer.Meta):
        model = Prescription
        read_only_fields = ScopedSerializer.Meta.read_only_fields + ["status"]

    def validate_content(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Conteúdo deve ser um objeto.")
        if "refraction" in value:
            validate_refraction(value["refraction"])
        if len(str(value)) > 20000:
            raise serializers.ValidationError("Conteúdo muito extenso.")
        return value


class SurgerySerializer(ScopedSerializer):
    class Meta(ScopedSerializer.Meta):
        model = Surgery

    def validate_checklist(self, value):
        keys = {"biometry", "microscopy", "clearance", "consent"}
        if (
            not isinstance(value, dict)
            or set(value) - keys
            or any(type(v) is not bool for v in value.values())
        ):
            raise serializers.ValidationError("Checklist inválido.")
        return value

    def validate(self, data):
        status = data.get("status", getattr(self.instance, "status", "planned"))
        checklist = data.get("checklist", getattr(self.instance, "checklist", {}))
        if status in ("ready", "completed") and not all(
            checklist.get(k) for k in ["biometry", "microscopy", "clearance", "consent"]
        ):
            raise serializers.ValidationError(
                "Conclua o checklist antes de preparar ou concluir a cirurgia."
            )
        return data


class ChargeSerializer(ScopedSerializer):
    class Meta(ScopedSerializer.Meta):
        model = Charge

    def validate(self, data):
        status = data.get("status", getattr(self.instance, "status", "pending"))
        data["paid_date"] = (
            (
                data.get("paid_date")
                or getattr(self.instance, "paid_date", None)
                or timezone.localdate()
            )
            if status == "paid"
            else None
        )
        return data


class FollowUpSerializer(ScopedSerializer):
    contact_consent = serializers.BooleanField(source="patient.contact_consent", read_only=True)

    class Meta(ScopedSerializer.Meta):
        model = FollowUp


class ClinicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clinic
        fields = ["id", "name", "doctor_name", "registration", "address", "phone"]
        read_only_fields = ["id"]


class AuditSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username")

    class Meta:
        model = AuditEvent
        fields = ["id", "action", "entity", "entity_id", "timestamp", "actor_name"]
