from django.contrib import admin
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from clinic import views
from clinic import ai

router = DefaultRouter()
for prefix, view in [
    ("patients", views.PatientViewSet),
    ("appointments", views.AppointmentViewSet),
    ("encounters", views.EncounterViewSet),
    ("exams", views.ExamViewSet),
    ("prescriptions", views.PrescriptionViewSet),
    ("surgeries", views.SurgeryViewSet),
    ("charges", views.ChargeViewSet),
    ("followups", views.FollowUpViewSet),
]:
    router.register(prefix, view)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(router.urls)),
    path("api/session/", views.session),
    path("api/auth/login/", views.sign_in),
    path("api/auth/logout/", views.sign_out),
    path("api/settings/", views.clinic_settings),
    path("api/dashboard/", views.dashboard),
    path("api/integrations/", views.integrations),
    path("api/audit/", views.audit_log),
    path("api/health/", views.health),
    path("api/ai/structure/", ai.structure),
    path("api/ai/transcribe/", ai.transcribe),
]
