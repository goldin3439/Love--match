from django.db import models


class GameRoom(models.Model):
    code = models.CharField(max_length=8, unique=True, db_index=True)
    p1_name = models.CharField(max_length=50)
    p2_name = models.CharField(max_length=50, blank=True, default="")
    phase = models.CharField(max_length=32, default="lobby")

    # Non-repeating history across restarts in this room
    used_r1_ids = models.JSONField(default=list, blank=True)
    used_r2_keys = models.JSONField(default=list, blank=True)
    used_r4_ids = models.JSONField(default=list, blank=True)
    used_r5_ids = models.JSONField(default=list, blank=True)

    # Round 1 — Know Me (30 pts max)
    r1_p1_set = models.JSONField(default=list, blank=True)
    r1_p2_set = models.JSONField(default=list, blank=True)
    r1_p1_guess = models.JSONField(default=list, blank=True)
    r1_p2_guess = models.JSONField(default=list, blank=True)
    r1_score = models.IntegerField(default=0)
    r1_winner = models.CharField(max_length=4, default="p1")

    # Round 2 — Perfect Match (20 pts max)
    r2_questions = models.JSONField(default=list, blank=True)
    r2_p1_answers = models.JSONField(default=list, blank=True)
    r2_p2_answers = models.JSONField(default=list, blank=True)
    r2_score = models.IntegerField(default=0)

    # Round 3 — Find My Ring (15 pts max)
    r3_p1_hide = models.JSONField(null=True, blank=True)
    r3_p2_hide = models.JSONField(null=True, blank=True)
    r3_p1_hunt_pts = models.IntegerField(null=True, blank=True)
    r3_p2_hunt_pts = models.IntegerField(null=True, blank=True)
    r3_p1_found = models.BooleanField(default=False)
    r3_p2_found = models.BooleanField(default=False)
    r3_score = models.IntegerField(default=0)

    # Round 4 — Guess My Funny Reaction (15 pts max)
    r4_p1_set = models.JSONField(default=list, blank=True)
    r4_p2_set = models.JSONField(default=list, blank=True)
    r4_p1_guess = models.JSONField(default=list, blank=True)
    r4_p2_guess = models.JSONField(default=list, blank=True)
    r4_score = models.IntegerField(default=0)

    # Round 5 — Understand My Heart (20 pts max)
    r5_questions = models.JSONField(default=list, blank=True)
    r5_p1_own = models.JSONField(default=list, blank=True)
    r5_p2_own = models.JSONField(default=list, blank=True)
    r5_p1_note = models.CharField(max_length=240, blank=True, default="")
    r5_p2_note = models.CharField(max_length=240, blank=True, default="")
    r5_p1_guess = models.JSONField(default=list, blank=True)
    r5_p2_guess = models.JSONField(default=list, blank=True)
    r5_score = models.IntegerField(default=0)

    # Final Results
    total_score = models.IntegerField(default=0)
    match_category = models.CharField(max_length=40, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.code} ({self.p1_name} & {self.p2_name or 'Waiting'})"