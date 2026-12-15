import csv
import io
import json
from datetime import date
from django.core.serializers.json import DjangoJSONEncoder
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, get_user_model
from django.db import transaction
from django.db.models import Sum
from django.http import FileResponse, HttpResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from .models import (
    Patient,
    Appointment,
    Encounter,
    Exam,
    Prescription,
    Surgery,
    Charge,
    FollowUp,
    AuditEvent,
    Clinic,
)
from .serializers import (
    PatientSerializer,
    AppointmentSerializer,
    EncounterSerializer,
    ExamSerializer,
    PrescriptionSerializer,
    SurgerySerializer,
    ChargeSerializer,
    FollowUpSerializer,
    ClinicSerializer,
    AuditSerializer,
)


class ClinicAccess(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated or not hasattr(request.user, "membership"):
            return False
        return not getattr(view, "clinical", False) or request.user.membership.role in (
            "doctor",
            "admin",
        )


def audit(request, obj, action_name, snapshot=None):
    AuditEvent.objects.create(
        clinic=request.user.membership.clinic,
        actor=request.user,
        action=action_name,
        entity=obj.__class__.__name__,
        entity_id=str(obj.pk),
        snapshot=json.loads(json.dumps(snapshot or {}, cls=DjangoJSONEncoder)),
    )


class ScopedViewSet(viewsets.ModelViewSet):
    permission_classes = [ClinicAccess]
    http_method_names = ["get", "post", "patch", "head", "options"]
    clinical = False

    def get_queryset(self):
        return self.queryset.filter(clinic=self.request.user.membership.clinic)

    @transaction.atomic
    def perform_create(self, serializer):
        extra = {"clinic": self.request.user.membership.clinic}
        if hasattr(serializer.Meta.model, "author"):
            extra["author"] = self.request.user
        obj = serializer.save(**extra)
        audit(self.request, obj, "create", dict(serializer.data) if self.clinical else None)

    @transaction.atomic
    def perform_update(self, serializer):
        obj = serializer.save()
        audit(self.request, obj, "update", dict(serializer.data) if self.clinical else None)

    def retrieve(self, request, *args, **kwargs):
        response = super().retrieve(request, *args, **kwargs)
        audit(request, self.get_object(), "read")
        return response

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        audit(request, request.user.membership.clinic, f"list:{self.queryset.model.__name__}")
        return response


class PatientViewSet(ScopedViewSet):
    queryset = Patient.objects.all()
    serializer_class = PatientSerializer
    search_fields = ["name", "phone", "email"]
    filterset_fields = ["active"]


class AppointmentViewSet(ScopedViewSet):
    queryset = Appointment.objects.select_related("patient")
    serializer_class = AppointmentSerializer
    filterset_fields = ["patient", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        day = self.request.query_params.get("date")
        if day:
            try:
                parsed = date.fromisoformat(day)
            except ValueError:
                raise ValidationError({"date": "Data inválida."})
            qs = qs.filter(starts_at__date=parsed)
        return qs

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        # Serialize writes for the doctor's agenda; locks are effective on PostgreSQL.
        Clinic.objects.select_for_update().get(pk=request.user.membership.clinic_id)
        return super().create(request, *args, **kwargs)

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        Clinic.objects.select_for_update().get(pk=request.user.membership.clinic_id)
        return super().partial_update(request, *args, **kwargs)


class EncounterViewSet(ScopedViewSet):
    queryset = Encounter.objects.select_related("patient", "author")
    serializer_class = EncounterSerializer
    filterset_fields = ["patient"]
    clinical = True

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        # Lock the row before validation so simultaneous finalization cannot be overwritten.
        self.queryset = self.queryset.select_for_update(of=("self",))
        return super().partial_update(request, *args, **kwargs)


class ExamViewSet(ScopedViewSet):
    queryset = Exam.objects.select_related("patient")
    serializer_class = ExamSerializer
    filterset_fields = ["patient", "status"]
    clinical = True

    @action(detail=True, methods=["get"])
    def image(self, request, pk=None):
        obj = self.get_object()
        if not obj.image:
            return Response({"detail": "Este exame ainda não tem imagem."}, status=404)
        audit(request, obj, "read:image")
        response = FileResponse(obj.image.open("rb"))
        response["Cache-Control"] = "private, no-store"
        response["Content-Disposition"] = "inline"
        return response


class PrescriptionViewSet(ScopedViewSet):
    queryset = Prescription.objects.select_related("patient")
    serializer_class = PrescriptionSerializer
    filterset_fields = ["patient"]
    clinical = True


class SurgeryViewSet(ScopedViewSet):
    queryset = Surgery.objects.select_related("patient")
    serializer_class = SurgerySerializer
    filterset_fields = ["patient", "status"]
    clinical = True


def safe_csv_cell(value):
    value = str(value)
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")) else value


class ChargeViewSet(ScopedViewSet):
    queryset = Charge.objects.select_related("patient")
    serializer_class = ChargeSerializer
    filterset_fields = ["patient", "status"]

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        buffer = io.StringIO()
        writer = csv.writer(buffer, delimiter=";")
        writer.writerow(["Paciente", "Descrição", "Valor", "Vencimento", "Status", "Pagador"])
        for obj in self.filter_queryset(self.get_queryset()):
            writer.writerow(
                [
                    safe_csv_cell(v)
                    for v in [
                        obj.patient.name,
                        obj.description,
                        obj.amount,
                        obj.due_date,
                        obj.get_status_display(),
                        obj.payer,
                    ]
                ]
            )
        audit(request, request.user.membership.clinic, "export:charges")
        response = HttpResponse(
            "\ufeff" + buffer.getvalue(), content_type="text/csv; charset=utf-8"
        )
        response["Content-Disposition"] = 'attachment; filename="iris-financeiro.csv"'
        response["Cache-Control"] = "no-store"
        return response


class FollowUpViewSet(ScopedViewSet):
    queryset = FollowUp.objects.select_related("patient")
    serializer_class = FollowUpSerializer
    filterset_fields = ["patient", "status"]


@api_view(["GET"])
@permission_classes([AllowAny])
def session(request):
    data = {"csrfToken": get_token(request), "authenticated": False, "demo": settings.DEMO_MODE}
    if request.user.is_authenticated and hasattr(request.user, "membership"):
        data.update(
            authenticated=True,
            user={
                "name": request.user.first_name or request.user.username,
                "role": request.user.membership.role,
            },
            clinic=ClinicSerializer(request.user.membership.clinic).data,
        )
    return Response(data)


@api_view(["POST"])
@permission_classes([AllowAny])
def sign_in(request):
    SessionAuthentication().enforce_csrf(request)
    if request.data.get("demo") and settings.DEMO_MODE:
        user = get_user_model().objects.filter(username="demo@iris.local", is_active=True).first()
        if not user:
            return Response(
                {"detail": "Execute seed_demo para preparar a demonstração."}, status=503
            )
    else:
        user = authenticate(
            request,
            username=request.data.get("username", ""),
            password=request.data.get("password", ""),
        )
    if not user or not hasattr(user, "membership"):
        return Response({"detail": "Credenciais inválidas ou usuário sem clínica."}, status=400)
    login(request, user)
    return Response({"ok": True, "csrfToken": get_token(request)})


@api_view(["POST"])
def sign_out(request):
    logout(request)
    return Response({"ok": True})


@api_view(["GET", "PATCH"])
@permission_classes([ClinicAccess])
def clinic_settings(request):
    clinic = request.user.membership.clinic
    if request.method == "PATCH":
        if request.user.membership.role not in ("doctor", "admin"):
            raise PermissionDenied()
        serializer = ClinicSerializer(clinic, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit(request, clinic, "update:settings")
    return Response(ClinicSerializer(clinic).data)


@api_view(["GET"])
@permission_classes([ClinicAccess])
def dashboard(request):
    clinic = request.user.membership.clinic
    today = timezone.localdate()
    appointments = Appointment.objects.filter(clinic=clinic, starts_at__date=today).exclude(
        status="cancelled"
    )
    charges = Charge.objects.filter(clinic=clinic)
    monthly = charges.filter(
        paid_date__year=today.year, paid_date__month=today.month, status="paid"
    )
    result = {
        "date": str(today),
        "patients": Patient.objects.filter(clinic=clinic, active=True).count(),
        "appointments": appointments.count(),
        "completed": appointments.filter(status="completed").count(),
        "waiting": appointments.filter(status="waiting").count(),
        "revenue": monthly.aggregate(total=Sum("amount"))["total"] or 0,
        "receivable": charges.filter(status="pending").aggregate(total=Sum("amount"))["total"] or 0,
        "followups": FollowUp.objects.filter(
            clinic=clinic, status="pending", due_date__lte=today
        ).count(),
    }
    if request.user.membership.role != "reception":
        result.update(
            exams_pending=Exam.objects.filter(clinic=clinic, status="pending").count(),
            surgeries=Surgery.objects.filter(clinic=clinic).exclude(status="completed").count(),
        )
    return Response(result)


@api_view(["GET"])
@permission_classes([ClinicAccess])
def integrations(request):
    return Response(
        [
            {
                "id": "ai",
                "name": "Copiloto clínico",
                "provider": "OpenAI",
                "configured": bool(settings.OPENAI_API_KEY),
                "detail": "Organização de texto em rascunho, com consentimento e revisão médica.",
            },
            {
                "id": "dicom",
                "name": "Equipamentos e DICOM",
                "provider": "PACS / DICOMweb",
                "configured": False,
                "detail": "Conector pendente. Importação manual de imagens disponível.",
            },
            {
                "id": "whatsapp",
                "name": "Secretária virtual",
                "provider": "WhatsApp Business",
                "configured": False,
                "detail": "Conector pendente. A fila de acompanhamento funciona dentro do sistema.",
            },
            {
                "id": "signature",
                "name": "Assinatura digital",
                "provider": "ICP-Brasil",
                "configured": False,
                "detail": "Conector pendente. Documentos são rascunhos sem assinatura digital.",
            },
            {
                "id": "tiss",
                "name": "Faturamento TISS",
                "provider": "ANS / operadoras",
                "configured": False,
                "detail": "XML e validação XSD pendentes. Gestão de recebíveis e CSV disponíveis.",
            },
            {
                "id": "video",
                "name": "Teleoftalmologia",
                "provider": "LiveKit",
                "configured": False,
                "detail": "Sala de vídeo e gravação dependem de implantação do serviço.",
            },
            {
                "id": "nfse",
                "name": "Nota fiscal de serviço",
                "provider": "NFS-e",
                "configured": False,
                "detail": "Conector fiscal pendente; recebimentos não emitem nota fiscal.",
            },
        ]
    )


@api_view(["GET"])
@permission_classes([ClinicAccess])
def audit_log(request):
    if request.user.membership.role not in ("admin", "doctor"):
        raise PermissionDenied()
    return Response(
        AuditSerializer(
            AuditEvent.objects.filter(clinic=request.user.membership.clinic)[:100], many=True
        ).data
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok", "service": "iris-api"})
