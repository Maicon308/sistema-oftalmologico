import uuid
from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models


class Clinic(models.Model):
    name = models.CharField(max_length=120, default="Íris · Oftalmologia")
    doctor_name = models.CharField(max_length=120, default="Dra. Helena Martins")
    registration = models.CharField(max_length=40, blank=True)
    address = models.CharField(max_length=240, blank=True)
    phone = models.CharField(max_length=30, blank=True)


class Membership(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="membership"
    )
    clinic = models.ForeignKey(Clinic, on_delete=models.PROTECT)
    role = models.CharField(
        max_length=20,
        choices=[("doctor", "Médico"), ("reception", "Recepção"), ("admin", "Administrador")],
    )


class Record(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    clinic = models.ForeignKey(Clinic, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Patient(Record):
    name = models.CharField(max_length=160)
    birth_date = models.DateField()
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    insurance = models.CharField(max_length=100, default="Particular")
    source = models.CharField(max_length=40, default="Indicação")
    allergies = models.TextField(blank=True)
    medications = models.TextField(blank=True)
    ocular_history = models.TextField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    contact_consent = models.BooleanField(default=False)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]


class Appointment(Record):
    STATUS = [
        ("confirmed", "Confirmado"),
        ("waiting", "Na recepção"),
        ("in_progress", "Em atendimento"),
        ("completed", "Concluído"),
        ("cancelled", "Cancelado"),
    ]
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    starts_at = models.DateTimeField()
    duration = models.PositiveSmallIntegerField(
        default=30, validators=[MinValueValidator(5), MaxValueValidator(240)]
    )
    kind = models.CharField(
        max_length=30,
        choices=[
            ("Consulta", "Consulta"),
            ("Retorno", "Retorno"),
            ("Exame", "Exame"),
            ("Encaixe", "Encaixe"),
        ],
    )
    status = models.CharField(max_length=20, choices=STATUS, default="confirmed")
    location = models.CharField(max_length=120, default="Consultório principal")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["starts_at"]
        indexes = [models.Index(fields=["clinic", "starts_at"])]


class Encounter(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    appointment = models.ForeignKey(Appointment, null=True, blank=True, on_delete=models.PROTECT)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    specialty = models.CharField(max_length=40, default="Oftalmologia geral")
    complaint = models.TextField(blank=True)
    anamnesis = models.TextField(blank=True)
    examination = models.TextField(blank=True)
    assessment = models.TextField(blank=True)
    plan = models.TextField(blank=True)
    pio_od = models.DecimalField(
        max_digits=4,
        decimal_places=1,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(80)],
    )
    pio_oe = models.DecimalField(
        max_digits=4,
        decimal_places=1,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(80)],
    )
    refraction = models.JSONField(default=dict, blank=True)
    drawing = models.JSONField(default=list, blank=True)
    status = models.CharField(
        max_length=20, choices=[("draft", "Rascunho"), ("final", "Finalizado")], default="draft"
    )

    class Meta:
        ordering = ["-created_at"]


def exam_path(instance, filename):
    extension = filename.rsplit(".", 1)[-1].lower()
    return f"exams/{instance.clinic_id}/{uuid.uuid4()}.{extension}"


class Exam(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    kind = models.CharField(max_length=50)
    eye = models.CharField(
        max_length=2, choices=[("OD", "OD"), ("OE", "OE"), ("AO", "AO")], default="AO"
    )
    performed_on = models.DateField()
    image = models.ImageField(upload_to=exam_path, null=True, blank=True)
    report = models.TextField(blank=True)
    status = models.CharField(
        max_length=20, choices=[("pending", "A laudar"), ("reported", "Laudado")], default="pending"
    )

    class Meta:
        ordering = ["-performed_on"]


class Prescription(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    kind = models.CharField(
        max_length=20,
        choices=[
            ("optical", "Óculos"),
            ("contact", "Lentes de contato"),
            ("medication", "Medicamentos"),
        ],
    )
    content = models.JSONField(default=dict)
    instructions = models.TextField(blank=True)
    # Drafts only. A provider-verified signature workflow is required for legal digital issuance.
    status = models.CharField(max_length=20, default="draft", editable=False)

    class Meta:
        ordering = ["-created_at"]


class Surgery(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    procedure = models.CharField(max_length=120)
    eye = models.CharField(max_length=2, choices=[("OD", "OD"), ("OE", "OE")])
    scheduled_at = models.DateTimeField()
    hospital = models.CharField(max_length=120)
    team = models.CharField(max_length=200, blank=True)
    lens_model = models.CharField(max_length=120, blank=True)
    lens_power = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    lens_serial = models.CharField(max_length=120, blank=True)
    formula = models.CharField(max_length=50, blank=True)
    target_refraction = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    residual_refraction = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    checklist = models.JSONField(default=dict, blank=True)
    status = models.CharField(
        max_length=20,
        choices=[("planned", "Planejada"), ("ready", "Preparada"), ("completed", "Realizada")],
        default="planned",
    )

    class Meta:
        ordering = ["scheduled_at"]


class Charge(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    description = models.CharField(max_length=180)
    amount = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    due_date = models.DateField()
    paid_date = models.DateField(null=True, blank=True)
    payer = models.CharField(max_length=120, default="Particular")
    method = models.CharField(
        max_length=20,
        choices=[
            ("Pix", "Pix"),
            ("Cartão", "Cartão"),
            ("Dinheiro", "Dinheiro"),
            ("Convênio", "Convênio"),
        ],
        default="Pix",
    )
    status = models.CharField(
        max_length=20,
        choices=[("pending", "Pendente"), ("paid", "Recebido"), ("denied", "Glosa")],
        default="pending",
    )

    class Meta:
        ordering = ["-due_date"]


class FollowUp(Record):
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT)
    kind = models.CharField(max_length=60, default="Retorno anual")
    due_date = models.DateField()
    message = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=[
            ("pending", "Pendente"),
            ("contacted", "Contato registrado"),
            ("scheduled", "Agendado"),
        ],
        default="pending",
    )

    class Meta:
        ordering = ["due_date"]


class AuditEvent(models.Model):
    clinic = models.ForeignKey(Clinic, on_delete=models.PROTECT)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    action = models.CharField(max_length=80)
    entity = models.CharField(max_length=60)
    entity_id = models.CharField(max_length=80)
    timestamp = models.DateTimeField(auto_now_add=True)
    # Clinical revisions are retained separately from operational logs, never returned by the audit API.
    snapshot = models.JSONField(default=dict)

    class Meta:
        ordering = ["-timestamp"]
