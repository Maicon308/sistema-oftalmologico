from datetime import date, datetime, time, timedelta
from decimal import Decimal
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from clinic.models import (
    Clinic,
    Membership,
    Patient,
    Appointment,
    Encounter,
    Exam,
    Surgery,
    Charge,
    FollowUp,
    Prescription,
)


class Command(BaseCommand):
    help = "Cria dados inteiramente fictícios. Permitido somente em modo de demonstração local."

    @transaction.atomic
    def handle(self, *args, **kwargs):
        if not settings.DEMO_MODE:
            raise CommandError("Ative DJANGO_DEBUG=true e DEMO_MODE=true para usar seed_demo.")
        if get_user_model().objects.filter(username="demo@iris.local").exists():
            self.stdout.write("Demonstração já existe. Nenhum dado foi substituído.")
            return
        clinic = Clinic.objects.create(
            name="Íris · Oftalmologia",
            doctor_name="Dra. Helena Martins",
            registration="CRM DEMO · sem validade",
            address="Av. das Acácias, 120 · Consultório 402",
            phone="(11) 0000-0000",
        )
        user = get_user_model().objects.create_user(
            username="demo@iris.local", first_name="Dra. Helena Martins", password=None
        )
        Membership.objects.create(user=user, clinic=clinic, role="doctor")
        today = timezone.localdate()
        names = [
            "Mariana Costa",
            "Antônio Ferreira",
            "Beatriz Oliveira",
            "Carlos Eduardo Lima",
            "Luciana Almeida",
            "Roberto Mendes",
            "Sofia Ribeiro",
            "Paulo Henrique Santos",
            "Ana Clara Souza",
            "Fernando Rocha",
            "Isabela Moreira",
            "Cláudia Nunes",
        ]
        patients = []
        for i, name in enumerate(names):
            p = Patient.objects.create(
                clinic=clinic,
                name=name,
                birth_date=date(1955 + i * 3, (i % 12) + 1, 12),
                insurance=["Particular", "Unimed", "Bradesco Saúde"][i % 3],
                source=["Indicação", "Google", "Instagram"][i % 3],
                phone=f"(11) 0000-{i:04d}",
                email=f"paciente{i}@example.invalid",
                contact_consent=i % 4 != 0,
                allergies="Alergia relatada a conservantes — confirmar em consulta"
                if i == 0
                else "",
                medications="Colírio em uso informado pelo paciente" if i < 3 else "",
                ocular_history="Acompanhamento oftalmológico periódico. Dados fictícios para demonstração.",
                tags=[["Glaucoma"], ["Catarata"], ["Rotina"], ["Retina"]][i % 4],
            )
            patients.append(p)
            for j in range(3):
                record = Encounter.objects.create(
                    clinic=clinic,
                    patient=p,
                    author=user,
                    specialty="Oftalmologia geral",
                    complaint="Revisão periódica da visão",
                    anamnesis="Registro fictício para demonstrar o histórico clínico.",
                    examination="Exame registrado para demonstração.",
                    assessment="Avaliação de rotina — exemplo fictício.",
                    plan="Acompanhamento conforme avaliação individual.",
                    pio_od=18 - j,
                    pio_oe=17 - j,
                    refraction={
                        "od": {
                            "sphere": "-1.25",
                            "cylinder": "-0.50",
                            "axis": "90",
                            "addition": "1.00",
                            "acuity": "20/20",
                        },
                        "oe": {
                            "sphere": "-1.50",
                            "cylinder": "-0.75",
                            "axis": "85",
                            "addition": "1.00",
                            "acuity": "20/25",
                        },
                    },
                    status="final",
                )
                Encounter.objects.filter(pk=record.pk).update(
                    created_at=timezone.now() - timedelta(days=(3 - j) * 180)
                )
        for i, p in enumerate(patients[:9]):
            hour, minute = divmod(8 * 60 + i * 40, 60)
            Appointment.objects.create(
                clinic=clinic,
                patient=p,
                starts_at=timezone.make_aware(datetime.combine(today, time(hour, minute))),
                duration=40,
                kind=["Consulta", "Retorno", "Exame"][i % 3],
                status=[
                    "completed",
                    "completed",
                    "in_progress",
                    "waiting",
                    "waiting",
                    "confirmed",
                    "confirmed",
                    "confirmed",
                    "confirmed",
                ][i],
            )
        for i, p in enumerate(patients[:8]):
            Exam.objects.create(
                clinic=clinic,
                patient=p,
                kind=["OCT de mácula", "Retinografia", "Campimetria", "Topografia corneana"][i % 4],
                eye=["OD", "OE"][i % 2],
                performed_on=today - timedelta(days=i * 5),
                status="pending" if i < 4 else "reported",
                report="" if i < 4 else "Exemplo de registro. Sem imagem diagnóstica anexada.",
            )
        Exam.objects.create(
            clinic=clinic,
            patient=patients[0],
            kind="OCT de mácula",
            eye="OD",
            performed_on=today - timedelta(days=365),
            status="reported",
            report="Exame anterior fictício.",
        )
        for i, p in enumerate(patients[1:5]):
            Surgery.objects.create(
                clinic=clinic,
                patient=p,
                procedure=["Facoemulsificação + LIO", "Cirurgia de catarata"][i % 2],
                eye=["OD", "OE"][i % 2],
                scheduled_at=timezone.make_aware(
                    datetime.combine(today + timedelta(days=i + 2), time(8 + i, 0))
                ),
                hospital=["Hospital Santa Luz", "Centro Cirúrgico Vista"][i % 2],
                lens_model="Modelo a definir",
                formula="Registro externo",
                target_refraction=Decimal("-0.25"),
                checklist={
                    "biometry": True,
                    "microscopy": i != 2,
                    "clearance": i == 0,
                    "consent": i == 0,
                },
                status="ready" if i == 0 else "planned",
            )
        for i in range(26):
            paid = i < 18
            Charge.objects.create(
                clinic=clinic,
                patient=patients[i % 12],
                description=["Consulta oftalmológica", "Exame OCT", "Repasse cirúrgico"][i % 3],
                amount=[420, 680, 1850][i % 3],
                due_date=today - timedelta(days=i % 14),
                paid_date=today - timedelta(days=i % 10) if paid else None,
                payer=["Particular", "Unimed", "Hospital Santa Luz"][i % 3],
                method=["Pix", "Cartão", "Convênio"][i % 3],
                status="paid" if paid else ("denied" if i == 25 else "pending"),
            )
        for i, p in enumerate(patients[3:9]):
            FollowUp.objects.create(
                clinic=clinic,
                patient=p,
                kind=["Retorno anual", "Pós-operatório", "Revisão de lentes"][i % 3],
                due_date=today + timedelta(days=i - 3),
                message=f"Olá, {p.name.split()[0]}! Aqui é da equipe Íris. Podemos ajudar a agendar seu acompanhamento?",
            )
        Prescription.objects.create(
            clinic=clinic,
            patient=patients[0],
            author=user,
            kind="optical",
            content={
                "refraction": {
                    "od": {"sphere": "-1.25", "cylinder": "-0.50", "axis": "90"},
                    "oe": {"sphere": "-1.50", "cylinder": "-0.75", "axis": "85"},
                },
                "lens": "Visão simples",
            },
            instructions="Documento fictício de demonstração. Revisar antes de emitir.",
        )
        self.stdout.write(
            self.style.SUCCESS("Íris pronta: 12 pacientes fictícios e dados em todos os módulos.")
        )
