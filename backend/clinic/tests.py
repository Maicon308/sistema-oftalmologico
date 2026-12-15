import io
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch, Mock
from PIL import Image
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase, APIClient
from .models import Clinic, Membership, Patient, Appointment, Encounter, Charge, AuditEvent


@override_settings(
    SECURE_SSL_REDIRECT=False,
    SESSION_COOKIE_SECURE=False,
    CSRF_COOKIE_SECURE=False,
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class ClinicTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.clinic = Clinic.objects.create(name="Clínica teste")
        self.other_clinic = Clinic.objects.create(name="Outra clínica")
        self.doctor = get_user_model().objects.create_user(
            "doctor", password="test-only-password-897!", first_name="Médica teste"
        )
        self.reception = get_user_model().objects.create_user(
            "reception", password="test-only-password-897!"
        )
        self.other_doctor = get_user_model().objects.create_user(
            "other", password="test-only-password-897!"
        )
        Membership.objects.create(user=self.doctor, clinic=self.clinic, role="doctor")
        Membership.objects.create(user=self.reception, clinic=self.clinic, role="reception")
        Membership.objects.create(user=self.other_doctor, clinic=self.other_clinic, role="doctor")
        self.patient = Patient.objects.create(
            clinic=self.clinic,
            name="Paciente teste",
            birth_date="1985-05-10",
            allergies="Teste sensível",
        )
        self.other_patient = Patient.objects.create(
            clinic=self.other_clinic, name="Paciente externo", birth_date="1970-02-15"
        )
        self.client.force_authenticate(self.doctor)
        self.start = timezone.now().replace(hour=10, minute=0, second=0, microsecond=0) + timedelta(
            days=1
        )

    def appointment(self, **overrides):
        return {
            "patient": str(self.patient.id),
            "starts_at": self.start.isoformat(),
            "duration": 40,
            "kind": "Consulta",
            **overrides,
        }

    def encounter(self, **overrides):
        return {
            "patient": str(self.patient.id),
            "assessment": "Avaliação informada",
            "plan": "Conduta informada",
            **overrides,
        }

    def test_unauthenticated_cannot_read_patient_or_financial_data(self):
        self.client.force_authenticate(None)
        for route in [
            "patients",
            "encounters",
            "exams",
            "prescriptions",
            "surgeries",
            "charges",
            "followups",
            "dashboard",
            "audit",
            "settings",
            "integrations",
        ]:
            self.assertEqual(self.client.get(f"/api/{route}/").status_code, 403, route)

    def test_patient_lists_are_scoped_to_membership(self):
        response = self.client.get("/api/patients/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([p["name"] for p in response.data], ["Paciente teste"])
        self.assertEqual(response["Cache-Control"], "private, no-store, max-age=0")

    def test_foreign_patient_cannot_be_read_or_modified(self):
        route = f"/api/patients/{self.other_patient.id}/"
        self.assertEqual(self.client.get(route).status_code, 404)
        self.assertEqual(self.client.patch(route, {"name": "Alterado"}).status_code, 404)

    def test_create_cannot_choose_other_clinic_or_author(self):
        response = self.client.post(
            "/api/encounters/",
            self.encounter(clinic=self.other_clinic.id, author=self.other_doctor.id),
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        obj = Encounter.objects.get(pk=response.data["id"])
        self.assertEqual(obj.clinic, self.clinic)
        self.assertEqual(obj.author, self.doctor)

    def test_foreign_patient_relation_rejected_for_all_resources(self):
        payloads = {
            "appointments": self.appointment(),
            "encounters": self.encounter(),
            "exams": {"kind": "OCT", "eye": "OD", "performed_on": str(timezone.localdate())},
            "prescriptions": {"kind": "optical", "content": {}},
            "surgeries": {
                "procedure": "Teste",
                "eye": "OD",
                "scheduled_at": self.start.isoformat(),
                "hospital": "Local",
            },
            "charges": {
                "description": "Consulta",
                "amount": "200.00",
                "due_date": str(timezone.localdate()),
            },
            "followups": {"kind": "Retorno", "due_date": str(timezone.localdate())},
        }
        for endpoint, payload in payloads.items():
            payload["patient"] = str(self.other_patient.id)
            response = self.client.post(f"/api/{endpoint}/", payload, format="json")
            self.assertEqual(response.status_code, 400, (endpoint, response.data))

    def test_reception_cannot_read_or_write_clinical_records(self):
        self.client.force_authenticate(self.reception)
        for route in ["encounters", "exams", "prescriptions", "surgeries"]:
            self.assertEqual(self.client.get(f"/api/{route}/").status_code, 403)
            self.assertEqual(self.client.post(f"/api/{route}/", {}, format="json").status_code, 403)
        patient = self.client.get("/api/patients/").data[0]
        for key in ["allergies", "medications", "ocular_history", "tags"]:
            self.assertNotIn(key, patient)
        self.client.patch(
            f"/api/patients/{self.patient.id}/", {"allergies": "Tentativa"}, format="json"
        )
        self.patient.refresh_from_db()
        self.assertEqual(self.patient.allergies, "Teste sensível")

    def test_reception_has_necessary_operational_access(self):
        self.client.force_authenticate(self.reception)
        for route in ["patients", "appointments", "charges", "followups", "dashboard"]:
            self.assertEqual(self.client.get(f"/api/{route}/").status_code, 200)
        self.assertNotIn("surgeries", self.client.get("/api/dashboard/").data)
        self.assertEqual(self.client.patch("/api/settings/", {"name": "Outra"}).status_code, 403)
        self.assertEqual(self.client.get("/api/audit/").status_code, 403)

    def test_user_without_membership_denied(self):
        user = get_user_model().objects.create_user("no-clinic", password=None)
        self.client.force_authenticate(user)
        self.assertEqual(self.client.get("/api/patients/").status_code, 403)

    def test_future_birth_date_rejected(self):
        response = self.client.post(
            "/api/patients/",
            {"name": "Novo", "birth_date": str(timezone.localdate() + timedelta(days=1))},
        )
        self.assertEqual(response.status_code, 400)

    def test_overlapping_appointments_rejected_and_adjacent_allowed(self):
        response = self.client.post("/api/appointments/", self.appointment(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        response = self.client.post(
            "/api/appointments/",
            self.appointment(starts_at=(self.start + timedelta(minutes=20)).isoformat()),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.post(
            "/api/appointments/",
            self.appointment(starts_at=(self.start + timedelta(minutes=40)).isoformat()),
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_rescheduling_checks_overlap_and_cancellation_releases_slot(self):
        first = self.client.post("/api/appointments/", self.appointment(), format="json").data
        second = self.client.post(
            "/api/appointments/",
            self.appointment(starts_at=(self.start + timedelta(hours=1)).isoformat()),
            format="json",
        ).data
        result = self.client.patch(
            f"/api/appointments/{second['id']}/",
            {"starts_at": self.start.isoformat()},
            format="json",
        )
        self.assertEqual(result.status_code, 400)
        self.client.patch(
            f"/api/appointments/{first['id']}/", {"status": "cancelled"}, format="json"
        )
        result = self.client.patch(
            f"/api/appointments/{second['id']}/",
            {"starts_at": self.start.isoformat()},
            format="json",
        )
        self.assertEqual(result.status_code, 200)

    def test_appointment_update_does_not_conflict_with_itself(self):
        first = self.client.post("/api/appointments/", self.appointment(), format="json").data
        response = self.client.patch(
            f"/api/appointments/{first['id']}/", {"status": "waiting"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "waiting")

    def test_invalid_agenda_date_is_a_400_not_server_error(self):
        self.assertEqual(self.client.get("/api/appointments/?date=invalid").status_code, 400)

    def test_appointment_duration_bounds(self):
        for duration in [0, 4, 241]:
            self.assertEqual(
                self.client.post(
                    "/api/appointments/", self.appointment(duration=duration), format="json"
                ).status_code,
                400,
            )

    def test_final_encounter_is_immutable_and_cannot_be_deleted(self):
        first = self.client.post("/api/encounters/", self.encounter(status="final"), format="json")
        self.assertEqual(first.status_code, 201, first.data)
        route = f"/api/encounters/{first.data['id']}/"
        self.assertEqual(
            self.client.patch(route, {"plan": "Mudança"}, format="json").status_code, 400
        )
        self.assertEqual(
            self.client.patch(route, {"status": "draft"}, format="json").status_code, 400
        )
        self.assertEqual(self.client.delete(route).status_code, 405)
        self.assertEqual(Encounter.objects.get(pk=first.data["id"]).plan, "Conduta informada")

    def test_finalization_requires_assessment_and_plan(self):
        self.assertEqual(
            self.client.post(
                "/api/encounters/", self.encounter(status="final", plan=""), format="json"
            ).status_code,
            400,
        )

    def test_encounter_pio_validation(self):
        for value in [-1, 81, "NaN"]:
            self.assertEqual(
                self.client.post(
                    "/api/encounters/", self.encounter(pio_od=value), format="json"
                ).status_code,
                400,
            )

    def test_refraction_json_validates_ranges_and_schema(self):
        for value in [
            {"od": {"axis": 200}},
            {"od": {"sphere": "NaN"}},
            {"od": {"cylinder": "Infinity"}},
            {"od": []},
            ["invalid"],
            {"right": {}},
        ]:
            response = self.client.post(
                "/api/encounters/", self.encounter(refraction=value), format="json"
            )
            self.assertEqual(response.status_code, 400, response.data)
        response = self.client.post(
            "/api/encounters/",
            self.encounter(
                refraction={"od": {"sphere": "-1.25", "cylinder": "-0.5", "axis": "90"}, "oe": {}}
            ),
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_drawing_rejects_markup_or_invalid_points(self):
        for value in ["<svg/>", [[[-10, 20]]], [[[1, 2, 3]]], [{"path": "<script/>"}]]:
            self.assertEqual(
                self.client.post(
                    "/api/encounters/", self.encounter(drawing=value), format="json"
                ).status_code,
                400,
            )
        self.assertEqual(
            self.client.post(
                "/api/encounters/", self.encounter(drawing=[[[10, 20], [30, 40]]]), format="json"
            ).status_code,
            201,
        )

    def test_draft_update_has_audited_revision_snapshot(self):
        response = self.client.post("/api/encounters/", self.encounter(), format="json")
        self.client.patch(
            f"/api/encounters/{response.data['id']}/", {"plan": "Revisão clínica"}, format="json"
        )
        events = AuditEvent.objects.filter(entity_id=response.data["id"]).order_by("timestamp")
        self.assertEqual(events.count(), 2)
        self.assertEqual(events[0].snapshot["plan"], "Conduta informada")
        self.assertEqual(events[1].snapshot["plan"], "Revisão clínica")
        for entry in self.client.get("/api/audit/").data:
            self.assertNotIn("snapshot", entry)

    def test_appointment_and_encounter_patient_must_match(self):
        other = Patient.objects.create(
            clinic=self.clinic, name="Mesmo consultório", birth_date="1990-01-01"
        )
        apt = Appointment.objects.create(
            clinic=self.clinic, patient=other, starts_at=self.start, kind="Consulta"
        )
        self.assertEqual(
            self.client.post(
                "/api/encounters/", self.encounter(appointment=str(apt.id)), format="json"
            ).status_code,
            400,
        )

    def test_surgery_requires_complete_preoperative_checklist(self):
        payload = {
            "patient": str(self.patient.id),
            "procedure": "Procedimento teste",
            "eye": "OD",
            "scheduled_at": self.start.isoformat(),
            "hospital": "Local",
            "status": "ready",
        }
        self.assertEqual(
            self.client.post("/api/surgeries/", payload, format="json").status_code, 400
        )
        payload["checklist"] = dict.fromkeys(
            ["biometry", "microscopy", "clearance", "consent"], True
        )
        response = self.client.post("/api/surgeries/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        payload["checklist"]["consent"] = "false"
        self.assertEqual(
            self.client.post("/api/surgeries/", payload, format="json").status_code, 400
        )

    def test_charge_payment_date_and_nonnegative_amount(self):
        payload = {
            "patient": str(self.patient.id),
            "description": "Consulta",
            "amount": "420.50",
            "due_date": str(timezone.localdate()),
            "status": "paid",
        }
        response = self.client.post("/api/charges/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["paid_date"], str(timezone.localdate()))
        route = f"/api/charges/{response.data['id']}/"
        response = self.client.patch(route, {"status": "pending"}, format="json")
        self.assertIsNone(response.data["paid_date"])
        self.assertEqual(self.client.patch(route, {"amount": "-1"}, format="json").status_code, 400)

    def test_csv_export_neutralizes_spreadsheet_formulas(self):
        self.patient.name = '=HYPERLINK("https://example.invalid")'
        self.patient.save()
        Charge.objects.create(
            clinic=self.clinic,
            patient=self.patient,
            description="+formula",
            amount=10,
            due_date=timezone.localdate(),
        )
        response = self.client.get("/api/charges/export/")
        self.assertEqual(response.status_code, 200)
        csv_text = response.content.decode("utf-8-sig")
        self.assertIn("'=HYPERLINK", csv_text)
        self.assertIn("'+formula", csv_text)
        self.assertEqual(AuditEvent.objects.filter(action="export:charges").count(), 1)

    def test_dashboard_uses_actual_monthly_receipts(self):
        Charge.objects.create(
            clinic=self.clinic,
            patient=self.patient,
            description="Recebido",
            amount=Decimal("123.45"),
            due_date=timezone.localdate(),
            paid_date=timezone.localdate(),
            status="paid",
        )
        Charge.objects.create(
            clinic=self.clinic,
            patient=self.patient,
            description="Pendente",
            amount=Decimal("50.00"),
            due_date=timezone.localdate(),
        )
        data = self.client.get("/api/dashboard/").data
        self.assertEqual(Decimal(data["revenue"]), Decimal("123.45"))
        self.assertEqual(Decimal(data["receivable"]), Decimal("50.00"))

    def test_prescription_cannot_claim_digital_signature(self):
        response = self.client.post(
            "/api/prescriptions/",
            {
                "patient": str(self.patient.id),
                "kind": "optical",
                "content": {"lens": "Teste"},
                "status": "signed",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "draft")

    def test_images_require_auth_and_clinic_scope(self):
        buffer = io.BytesIO()
        Image.new("RGB", (32, 32), color="white").save(buffer, format="PNG")
        with override_settings(
            STORAGES={
                "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
                "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
            }
        ):
            response = self.client.post(
                "/api/exams/",
                {
                    "patient": str(self.patient.id),
                    "kind": "Teste",
                    "performed_on": str(timezone.localdate()),
                    "eye": "OD",
                    "image": SimpleUploadedFile(
                        "test.png", buffer.getvalue(), content_type="image/png"
                    ),
                },
                format="multipart",
            )
            self.assertEqual(response.status_code, 201, response.data)
            self.assertNotIn("image", response.data)
            route = response.data["image_url"]
            image_response = self.client.get(route)
            self.assertEqual(image_response.status_code, 200)
            self.assertTrue(b"".join(image_response.streaming_content).startswith(b"\x89PNG"))
            image_response.close()
            self.client.force_authenticate(self.other_doctor)
            self.assertEqual(self.client.get(route).status_code, 404)
            self.client.force_authenticate(self.reception)
            self.assertEqual(self.client.get(route).status_code, 403)
            self.client.force_authenticate(None)
            self.assertEqual(self.client.get(route).status_code, 403)

    def test_non_image_upload_is_rejected(self):
        response = self.client.post(
            "/api/exams/",
            {
                "patient": str(self.patient.id),
                "kind": "Teste",
                "performed_on": str(timezone.localdate()),
                "image": SimpleUploadedFile(
                    "fake.png", b"<script>alert(1)</script>", content_type="image/png"
                ),
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)

    def test_clinic_identity_is_editable(self):
        response = self.client.patch(
            "/api/settings/", {"name": "Novo nome", "doctor_name": "Dra. Teste"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/session/").data["clinic"]["name"], "Novo nome")

    def test_login_enforces_csrf_even_for_anonymous_user(self):
        client = APIClient(enforce_csrf_checks=True)
        payload = {"username": "doctor", "password": "test-only-password-897!"}
        self.assertEqual(client.post("/api/auth/login/", payload, format="json").status_code, 403)
        csrf = client.get("/api/session/").data["csrfToken"]
        response = client.post("/api/auth/login/", payload, format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(client.get("/api/session/").data["authenticated"])
        self.assertEqual(
            client.post(
                "/api/patients/", {"name": "Teste", "birth_date": "1990-01-01"}, format="json"
            ).status_code,
            403,
        )
        csrf = response.data["csrfToken"]
        self.assertEqual(
            client.post("/api/auth/logout/", {}, format="json", HTTP_X_CSRFTOKEN=csrf).status_code,
            200,
        )
        self.assertFalse(client.get("/api/session/").data["authenticated"])

    @override_settings(DEMO_MODE=False)
    def test_demo_login_disabled_without_explicit_demo_mode(self):
        client = APIClient(enforce_csrf_checks=True)
        token = client.get("/api/session/").data["csrfToken"]
        self.assertEqual(
            client.post(
                "/api/auth/login/", {"demo": True}, format="json", HTTP_X_CSRFTOKEN=token
            ).status_code,
            400,
        )

    @override_settings(DEMO_MODE=False)
    def test_seed_refuses_non_demo_environments(self):
        with self.assertRaises(CommandError):
            call_command("seed_demo", stdout=io.StringIO())

    @override_settings(DEMO_MODE=True)
    def test_seed_is_idempotent_and_demo_account_has_no_password(self):
        call_command("seed_demo", stdout=io.StringIO())
        count = Patient.objects.count()
        call_command("seed_demo", stdout=io.StringIO())
        self.assertEqual(Patient.objects.count(), count)
        self.assertFalse(
            get_user_model().objects.get(username="demo@iris.local").has_usable_password()
        )

    @override_settings(OPENAI_API_KEY="")
    def test_ai_returns_clear_unconfigured_status(self):
        response = self.client.post(
            "/api/ai/structure/", {"text": "Notas de teste", "consent": True}, format="json"
        )
        self.assertEqual(response.status_code, 503)

    @override_settings(OPENAI_API_KEY="fake-test-key")
    @patch("clinic.ai.requests.post")
    def test_ai_requires_consent_and_does_not_write_encounters(self, provider):
        self.assertEqual(
            self.client.post("/api/ai/structure/", {"text": "Notas"}, format="json").status_code,
            400,
        )
        provider.assert_not_called()
        draft = {
            "complaint": "Revisão",
            "anamnesis": "",
            "examination": "",
            "assessment": "",
            "plan": "",
        }
        import json

        provider.return_value = Mock(
            json=lambda: {
                "status": "completed",
                "output": [
                    {
                        "type": "message",
                        "content": [{"type": "output_text", "text": json.dumps(draft)}],
                    }
                ],
            }
        )
        response = self.client.post(
            "/api/ai/structure/", {"text": "Revisão", "consent": True}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data, draft)
        self.assertEqual(Encounter.objects.count(), 0)
        self.assertFalse(provider.call_args.kwargs["json"]["store"])
        self.assertEqual(AuditEvent.objects.filter(action="ai:structure:consent").count(), 1)

    @override_settings(OPENAI_API_KEY="fake-test-key")
    @patch("clinic.ai.requests.post")
    def test_ai_rejects_incomplete_or_refused_outputs(self, provider):
        for body in [
            {"status": "incomplete"},
            {
                "status": "completed",
                "output": [{"type": "message", "content": [{"type": "refusal", "refusal": "no"}]}],
            },
        ]:
            provider.return_value = Mock(json=lambda: body)
            response = self.client.post(
                "/api/ai/structure/", {"text": "Teste", "consent": True}, format="json"
            )
            self.assertEqual(response.status_code, 502)

    @override_settings(OPENAI_API_KEY="fake-test-key")
    @patch("clinic.ai.requests.post")
    def test_reception_cannot_use_ai(self, provider):
        self.client.force_authenticate(self.reception)
        response = self.client.post(
            "/api/ai/structure/", {"text": "Teste", "consent": True}, format="json"
        )
        self.assertEqual(response.status_code, 403)
        provider.assert_not_called()
