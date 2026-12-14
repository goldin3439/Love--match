from django.urls import path
from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("sw.js", views.service_worker, name="service_worker"),
    path("api/room/create/", views.create_room, name="create_room"),
    path("api/room/join/", views.join_room, name="join_room"),
    path("api/room/<str:code>/state/", views.room_state, name="room_state"),
    path("api/room/<str:code>/r1/setup/", views.r1_setup, name="r1_setup"),
    path("api/room/<str:code>/r1/guess/", views.r1_guess, name="r1_guess"),
    path("api/room/<str:code>/r2/pick/", views.r2_pick, name="r2_pick"),
    path("api/room/<str:code>/r2/answer/", views.r2_answer, name="r2_answer"),
    path("api/room/<str:code>/r3/hide/", views.r3_hide, name="r3_hide"),
    path("api/room/<str:code>/r3/hunt/", views.r3_hunt, name="r3_hunt"),
    path("api/room/<str:code>/r4/setup/", views.r4_setup, name="r4_setup"),
    path("api/room/<str:code>/r4/guess/", views.r4_guess, name="r4_guess"),
    path("api/room/<str:code>/r5/pick/", views.r5_pick, name="r5_pick"),
    path("api/room/<str:code>/r5/own/", views.r5_own, name="r5_own"),
    path("api/room/<str:code>/r5/guess/", views.r5_guess, name="r5_guess"),
    path("api/room/<str:code>/show-results/", views.show_results, name="show_results"),
    path("api/room/<str:code>/replay/", views.replay_game, name="replay_game"),
]