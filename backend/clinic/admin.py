from django.contrib import admin
from .models import Clinic, Membership

admin.site.register(Clinic)
admin.site.register(Membership)
admin.site.site_header = "Íris · Administração de acesso"
