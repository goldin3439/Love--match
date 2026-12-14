from django.contrib import admin
from .models import GameRoom


@admin.register(GameRoom)
class GameRoomAdmin(admin.ModelAdmin):
    list_display = ("code", "p1_name", "p2_name", "phase", "total_score", "match_category", "updated_at")
    search_fields = ("code", "p1_name", "p2_name")