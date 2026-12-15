import json
import random
import string
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import GameRoom
from .question_pools import R1_POOL, R2_OPTION_CARDS, R3_SCENES, R4_SCENARIOS, R5_POOL


def _body(request):
    try:
        return json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return {}


def _gen_code():
    while True:
        code = "LUV" + "".join(random.choices(string.digits, k=3))
        if not GameRoom.objects.filter(code=code).exists():
            return code


def _unseen_pool(pool, used_ids, min_needed):
    used_set = set(used_ids or [])
    avail = [dict(q, opts=random.sample(q["opts"], len(q["opts"]))) for q in pool if q["id"] not in used_set]
    random.shuffle(avail)
    if len(avail) < min_needed:
        used_items = [dict(q, opts=random.sample(q["opts"], len(q["opts"]))) for q in pool if q["id"] in used_set]
        random.shuffle(used_items)
        avail.extend(used_items[: max(0, min_needed - len(avail))])
    return avail


def _strip_secret(items):
    return [{"id": x.get("id"), "q": x.get("q"), "opts": x.get("opts", [])} for x in items]


def _serialize_room(room, role):
    is_p1 = role == "p1"
    waiting = False

    if room.phase == "lobby":
        waiting = True
    elif room.phase == "r1_setup":
        waiting = bool(room.r1_p1_set) if is_p1 else bool(room.r1_p2_set)
    elif room.phase == "r1_guess":
        waiting = bool(room.r1_p1_guess) if is_p1 else bool(room.r1_p2_guess)
    elif room.phase == "r2_pick":
        waiting = role != room.r1_winner
    elif room.phase == "r2_answer":
        waiting = bool(room.r2_p1_answers) if is_p1 else bool(room.r2_p2_answers)
    elif room.phase == "r3_hide":
        waiting = bool(room.r3_p1_hide) if is_p1 else bool(room.r3_p2_hide)
    elif room.phase == "r3_hunt":
        waiting = (room.r3_p1_hunt_pts is not None) if is_p1 else (room.r3_p2_hunt_pts is not None)
    elif room.phase == "r4_setup":
        waiting = bool(room.r4_p1_set) if is_p1 else bool(room.r4_p2_set)
    elif room.phase == "r4_guess":
        waiting = bool(room.r4_p1_guess) if is_p1 else bool(room.r4_p2_guess)
    elif room.phase == "r5_pick":
        waiting = not is_p1
    elif room.phase == "r5_own":
        waiting = bool(room.r5_p1_own) if is_p1 else bool(room.r5_p2_own)
    elif room.phase == "r5_guess":
        waiting = bool(room.r5_p1_guess) if is_p1 else bool(room.r5_p2_guess)

    ring_winners = []
    if room.r3_p1_found:
        ring_winners.append(room.p1_name)
    if room.r3_p2_found:
        ring_winners.append(room.p2_name)

    data = {
        "code": room.code,
        "role": role,
        "p1_name": room.p1_name,
        "p2_name": room.p2_name,
        "phase": room.phase,
        "waiting": waiting,
        "r1_winner": room.r1_winner,
        "r1_winner_name": room.p1_name if room.r1_winner == "p1" else room.p2_name,
        "scores": {
            "r1": room.r1_score,
            "r2": room.r2_score,
            "r3": room.r3_score,
            "r4": room.r4_score,
            "r5": room.r5_score,
            "total": room.total_score,
            "category": room.match_category,
        },
        "i_found_ring": (room.r3_p1_found if is_p1 else room.r3_p2_found),
        "ring_winners": ring_winners,
        "notes": {
            "p1": room.r5_p1_note,
            "p2": room.r5_p2_note,
        },
    }

    if room.phase == "r1_setup":
        data["r1_pool"] = _unseen_pool(R1_POOL, room.used_r1_ids, 10)
    elif room.phase == "r1_guess":
        partner_set = room.r1_p2_set if is_p1 else room.r1_p1_set
        data["r1_partner_qs"] = _strip_secret(partner_set)
    elif room.phase == "r2_pick":
        data["r2_cards"] = [{"id": c["id"], "icon": c["icon"], "label": c["label"]} for c in R2_OPTION_CARDS]
    elif room.phase == "r2_answer":
        data["r2_questions"] = room.r2_questions
    elif room.phase == "r3_hide":
        data["r3_scenes"] = R3_SCENES
    elif room.phase == "r3_hunt":
        partner_hide = room.r3_p2_hide if is_p1 else room.r3_p1_hide
        if partner_hide:
            data["r3_puzzle"] = {"scene": partner_hide["scene"], "clues": partner_hide["clues"]}
            data["r3_scenes"] = R3_SCENES
    elif room.phase == "r4_setup":
        data["r4_pool"] = _unseen_pool(R4_SCENARIOS, room.used_r4_ids, 5)
    elif room.phase == "r4_guess":
        partner_set = room.r4_p2_set if is_p1 else room.r4_p1_set
        data["r4_partner_qs"] = _strip_secret(partner_set)
    elif room.phase == "r5_pick":
        data["r5_pool"] = _unseen_pool(R5_POOL, room.used_r5_ids, 5)
    elif room.phase in ("r5_own", "r5_guess"):
        data["r5_questions"] = room.r5_questions

    return data


@ensure_csrf_cookie
def index(request):
    return render(request, "game/index.html")


@require_POST
def create_room(request):
    payload = _body(request)
    p1 = (payload.get("name") or "").strip()[:50]
    if not p1:
        return JsonResponse({"error": "Enter your name."}, status=400)
    room = GameRoom.objects.create(code=_gen_code(), p1_name=p1, phase="lobby")
    request.session["room_code"] = room.code
    request.session["role"] = "p1"
    return JsonResponse(_serialize_room(room, "p1"))


@require_POST
def join_room(request):
    payload = _body(request)
    code = (payload.get("code") or "").strip().upper()
    p2 = (payload.get("name") or "").strip()[:50]
    if not code or not p2:
        return JsonResponse({"error": "Enter both your name and the room code."}, status=400)
    room = GameRoom.objects.filter(code=code).first()
    if not room:
        return JsonResponse({"error": "Room not found. Check the code and try again."}, status=404)
    if room.p2_name and request.session.get("room_code") == code and request.session.get("role") == "p2":
        return JsonResponse(_serialize_room(room, "p2"))
    if room.p2_name:
        return JsonResponse({"error": "This room already has two players."}, status=400)
    room.p2_name = p2
    room.phase = "r1_setup"
    room.save()
    request.session["room_code"] = room.code
    request.session["role"] = "p2"
    return JsonResponse(_serialize_room(room, "p2"))


@require_GET
def room_state(request, code):
    room = get_object_or_404(GameRoom, code=code.upper())
    role = request.session.get("role")
    if request.session.get("room_code") != room.code or role not in ("p1", "p2"):
        return JsonResponse({"error": "Not joined to this room."}, status=403)
    return JsonResponse(_serialize_room(room, role))


def _get_player_room(request, code):
    room = get_object_or_404(GameRoom, code=code.upper())
    role = request.session.get("role")
    if request.session.get("room_code") != room.code or role not in ("p1", "p2"):
        return None, None
    return room, role


@require_POST
def r1_setup(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    items = _body(request).get("items", [])
    if len(items) != 10 or any(not x.get("q") or not x.get("real") or len(x.get("opts", [])) < 2 for x in items):
        return JsonResponse({"error": "Select 10 questions and your answer for each."}, status=400)

    if role == "p1":
        room.r1_p1_set = items
    else:
        room.r1_p2_set = items

    used = set(room.used_r1_ids)
    for x in items:
        if x.get("id"):
            used.add(x["id"])
    room.used_r1_ids = list(used)

    if room.r1_p1_set and room.r1_p2_set:
        room.phase = "r1_guess"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r1_guess(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    guesses = _body(request).get("guesses", [])
    if len(guesses) != 10 or any(not g for g in guesses):
        return JsonResponse({"error": "Answer all 10 questions."}, status=400)

    if role == "p1":
        room.r1_p1_guess = guesses
    else:
        room.r1_p2_guess = guesses

    if room.r1_p1_guess and room.r1_p2_guess:
        c1 = sum(1 for i, q in enumerate(room.r1_p2_set) if room.r1_p1_guess[i] == q["real"])
        c2 = sum(1 for i, q in enumerate(room.r1_p1_set) if room.r1_p2_guess[i] == q["real"])
        room.r1_score = round((c1 + c2) * 1.5)
        room.r1_winner = "p1" if c1 >= c2 else "p2"
        room.phase = "r2_pick"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r2_pick(request, code):
    room, role = _get_player_room(request, code)
    if not room or role != room.r1_winner:
        return JsonResponse({"error": "Only the Round 1 winner picks Round 2 options."}, status=403)
    payload = _body(request)
    card_ids = payload.get("card_ids", [])
    custom_qs = payload.get("custom_questions", [])
    if len(card_ids) + len(custom_qs) != 10:
        return JsonResponse({"error": "Pick exactly 10 option cards/questions."}, status=400)

    used = set(room.used_r2_keys)
    chosen_qs = []
    for cq in custom_qs:
        q_txt = (cq.get("q") or "").strip()
        opts = [o.strip() for o in cq.get("opts", []) if o and o.strip()]
        if not q_txt or len(opts) < 2:
            return JsonResponse({"error": "Invalid custom question."}, status=400)
        random.shuffle(opts)
        chosen_qs.append({"q": q_txt, "opts": opts[:4]})

    for cid in card_ids:
        card = next((c for c in R2_OPTION_CARDS if c["id"] == cid), None)
        if not card:
            return JsonResponse({"error": "Invalid option card."}, status=400)
        pool = [{"q": v["q"], "opts": v["opts"], "key": f"{cid}:{i}"} for i, v in enumerate(card["vars"]) if f"{cid}:{i}" not in used]
        if not pool:
            pool = [{"q": v["q"], "opts": v["opts"], "key": f"{cid}:{i}"} for i, v in enumerate(card["vars"])]
        pick = random.choice(pool)
        used.add(pick["key"])
        opts_shuffled = list(pick["opts"])
        random.shuffle(opts_shuffled)
        chosen_qs.append({"q": pick["q"], "opts": opts_shuffled})

    room.used_r2_keys = list(used)
    room.r2_questions = chosen_qs
    room.phase = "r2_answer"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r2_answer(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    answers = _body(request).get("answers", [])
    if len(answers) != 10 or any(not a for a in answers):
        return JsonResponse({"error": "Pick an option for all 10 questions."}, status=400)

    if role == "p1":
        room.r2_p1_answers = answers
    else:
        room.r2_p2_answers = answers

    if room.r2_p1_answers and room.r2_p2_answers:
        matches = sum(1 for a, b in zip(room.r2_p1_answers, room.r2_p2_answers) if a == b)
        room.r2_score = matches * 2
        room.phase = "r3_hide"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r3_hide(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    payload = _body(request)
    scene = payload.get("scene")
    answer = (payload.get("answer") or "").strip()
    clues = [c.strip() for c in payload.get("clues", [])]
    if scene not in R3_SCENES or not answer or len(clues) != 5 or any(not c for c in clues):
        return JsonResponse({"error": "Select a room, hiding spot, and 5 clues."}, status=400)

    hide_data = {"scene": scene, "answer": answer, "clues": clues}
    if role == "p1":
        room.r3_p1_hide = hide_data
    else:
        room.r3_p2_hide = hide_data

    if room.r3_p1_hide and room.r3_p2_hide:
        room.phase = "r3_hunt"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r3_hunt(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    payload = _body(request)
    guess = (payload.get("guess") or "").strip().lower()
    clues_used = int(payload.get("clues_used") or 0)
    if not guess:
        return JsonResponse({"error": "Tap an item in the image first."}, status=400)

    target = room.r3_p2_hide if role == "p1" else room.r3_p1_hide
    found = guess == target["answer"].strip().lower()
    pts = 0 if not found else (8 if clues_used == 0 else 7 if clues_used <= 2 else 6 if clues_used <= 4 else 5)

    if role == "p1":
        room.r3_p1_hunt_pts = pts
        room.r3_p1_found = found
    else:
        room.r3_p2_hunt_pts = pts
        room.r3_p2_found = found

    if room.r3_p1_hunt_pts is not None and room.r3_p2_hunt_pts is not None:
        room.r3_score = min(15, room.r3_p1_hunt_pts + room.r3_p2_hunt_pts)
        room.phase = "r4_setup"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r4_setup(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    items = _body(request).get("items", [])
    if len(items) != 5 or any(not x.get("q") or not x.get("real") for x in items):
        return JsonResponse({"error": "Pick 5 scenarios and your real reaction for each."}, status=400)

    if role == "p1":
        room.r4_p1_set = items
    else:
        room.r4_p2_set = items

    used = set(room.used_r4_ids)
    for x in items:
        if x.get("id"):
            used.add(x["id"])
    room.used_r4_ids = list(used)

    if room.r4_p1_set and room.r4_p2_set:
        room.phase = "r4_guess"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r4_guess(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    guesses = _body(request).get("guesses", [])
    if len(guesses) != 5 or any(not g for g in guesses):
        return JsonResponse({"error": "Guess all 5 scenarios."}, status=400)

    if role == "p1":
        room.r4_p1_guess = guesses
    else:
        room.r4_p2_guess = guesses

    if room.r4_p1_guess and room.r4_p2_guess:
        c1 = sum(1 for i, q in enumerate(room.r4_p2_set) if room.r4_p1_guess[i] == q["real"])
        c2 = sum(1 for i, q in enumerate(room.r4_p1_set) if room.r4_p2_guess[i] == q["real"])
        room.r4_score = round((c1 + c2) * 1.5)
        room.phase = "r5_pick"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r5_pick(request, code):
    room, role = _get_player_room(request, code)
    if not room or role != "p1":
        return JsonResponse({"error": "Player 1 picks the 5 Round 5 questions."}, status=403)
    payload = _body(request)
    q_ids = payload.get("question_ids", [])
    custom_qs = payload.get("custom_questions", [])
    qs = [dict(q, opts=random.sample(q["opts"], len(q["opts"]))) for q in R5_POOL if q["id"] in q_ids]
    for cq in custom_qs:
        q_txt = (cq.get("q") or "").strip()
        opts = [o.strip() for o in cq.get("opts", []) if o and o.strip()]
        if q_txt and len(opts) >= 2:
            random.shuffle(opts)
            qs.append({"id": cq.get("id") or f"r5_c_{random.randint(1000,9999)}", "q": q_txt, "opts": opts[:4]})
    qs = qs[:5]
    if len(qs) != 5:
        return JsonResponse({"error": "Pick 5 emotional questions."}, status=400)

    room.used_r5_ids = list(set(room.used_r5_ids) | set(q_ids))
    room.r5_questions = qs
    room.phase = "r5_own"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r5_own(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    payload = _body(request)
    answers = payload.get("answers", [])
    note = (payload.get("note") or "").strip()[:240] or "So happy to share this memory with you ♥"
    if len(answers) != 5 or any(not a for a in answers):
        return JsonResponse({"error": "Answer all 5 questions."}, status=400)

    if role == "p1":
        room.r5_p1_own = answers
        room.r5_p1_note = note
    else:
        room.r5_p2_own = answers
        room.r5_p2_note = note

    if room.r5_p1_own and room.r5_p2_own:
        room.phase = "r5_guess"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def r5_guess(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    guesses = _body(request).get("guesses", [])
    if len(guesses) != 5 or any(not g for g in guesses):
        return JsonResponse({"error": "Guess all 5 questions."}, status=400)

    if role == "p1":
        room.r5_p1_guess = guesses
    else:
        room.r5_p2_guess = guesses

    if room.r5_p1_guess and room.r5_p2_guess:
        mutual = sum(
            1 for i in range(5)
            if room.r5_p1_guess[i] == room.r5_p2_own[i] and room.r5_p2_guess[i] == room.r5_p1_own[i]
        )
        room.r5_score = mutual * 4
        total = room.r1_score + room.r2_score + room.r3_score + room.r4_score + room.r5_score
        room.total_score = total
        if total >= 90:
            room.match_category = "Marriage Match"
        elif total >= 60:
            room.match_category = "Lovers Match"
        elif total >= 50:
            room.match_category = "Friend Match"
        else:
            room.match_category = "No Match"
        room.phase = "ring_reveal" if (room.r3_p1_found or room.r3_p2_found) else "results"
    room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def show_results(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    if room.phase == "ring_reveal":
        room.phase = "results"
        room.save()
    return JsonResponse(_serialize_room(room, role))


@require_POST
def replay_game(request, code):
    room, role = _get_player_room(request, code)
    if not room:
        return JsonResponse({"error": "Unauthorized."}, status=403)
    room.phase = "r1_setup"
    room.r1_p1_set = []
    room.r1_p2_set = []
    room.r1_p1_guess = []
    room.r1_p2_guess = []
    room.r1_score = 0
    room.r2_questions = []
    room.r2_p1_answers = []
    room.r2_p2_answers = []
    room.r2_score = 0
    room.r3_p1_hide = None
    room.r3_p2_hide = None
    room.r3_p1_hunt_pts = None
    room.r3_p2_hunt_pts = None
    room.r3_p1_found = False
    room.r3_p2_found = False
    room.r3_score = 0
    room.r4_p1_set = []
    room.r4_p2_set = []
    room.r4_p1_guess = []
    room.r4_p2_guess = []
    room.r4_score = 0
    room.r5_questions = []
    room.r5_p1_own = []
    room.r5_p2_own = []
    room.r5_p1_note = ""
    room.r5_p2_note = ""
    room.r5_p1_guess = []
    room.r5_p2_guess = []
    room.r5_score = 0
    room.total_score = 0
    room.match_category = ""
    room.save()
    return JsonResponse(_serialize_room(room, role))
    

def service_worker(request):
    js = '''self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request));
});
'''
    return HttpResponse(js, content_type="application/javascript")
