"""Configurable activity bank for the initial educational assessment.

Every generator is deterministic for a given random generator and returns:
    {"public": {...}, "expected": {...}, "meta": {...}}
`public` is safe for the child screen. `expected` is kept server-side in the session's
`current_activity` and copied into the observation for traceability; it is NEVER sent
to the client. Quantities and geometry are exact (rendered as SVG on the client).

Age groupings (5–7, 8–10, 11–13) are content-design categories, not developmental norms.
"""
from __future__ import annotations

import random
from typing import Any, Callable

Lang = str  # "fr" | "ar"


def L(fr: str, ar: str) -> dict:
    return {"fr": fr, "ar": ar}


# --------------------------------------------------------------------------- worlds

WORLDS: list[dict] = [
    {"id": "attention", "order": 1, "domain": "attention_instructions", "core_games": ["find_object"], "optional_games": ["follow_path"],
     "title": L("La forêt attentive", "غابة الانتباه"),
     "objective": L("Suivre des consignes et sélectionner une information parmi d'autres", "اتّباع التعليمات واختيار معلومة من بين معلومات أخرى")},
    {"id": "memory", "order": 2, "domain": "memory_sequencing", "core_games": ["sequence_recall"], "optional_games": ["memory_pairs"],
     "title": L("Le jardin des souvenirs", "حديقة الذكريات"),
     "objective": L("Retenir et remettre en ordre une courte suite", "تذكّر سلسلة قصيرة وإعادة ترتيبها")},
    {"id": "shapes", "order": 3, "domain": "visual_spatial", "core_games": ["shape_match"], "optional_games": [],
     "title": L("L'île des formes", "جزيرة الأشكال"),
     "objective": L("Reconnaître des formes identiques (taille, orientation)", "التعرّف على الأشكال المتطابقة (الحجم، الاتّجاه)")},
    {"id": "village", "order": 4, "domain": "planning_organization", "core_games": ["schoolbag"], "optional_games": ["story_order"],
     "title": L("Le village des défis", "قرية التحدّيات"),
     "objective": L("Organiser du matériel et ordonner des étapes", "تنظيم الأدوات وترتيب المراحل")},
    {"id": "workshop", "order": 5, "domain": "functional_interaction", "core_games": ["connect_stars"], "optional_games": [],
     "title": L("L'atelier des artistes", "ورشة الفنّانين"),
     "objective": L("Interagir avec l'écran pour relier des points dans l'ordre", "التفاعل مع الشاشة لربط نقاط بالترتيب")},
    {"id": "treasure", "order": 6, "domain": "school_competencies", "core_games": ["math_task"], "optional_games": [],
     "title": L("Le trésor des savoirs", "كنز المعرفة"),
     "objective": L("Observer comment la présentation influence l'accès à une même tâche scolaire",
                    "ملاحظة كيف تؤثّر طريقة العرض في الوصول إلى نفس المهمّة المدرسية")},
]
WORLD_BY_ID = {w["id"]: w for w in WORLDS}

GAME_META: dict[str, dict] = {
    "find_object": {"world": "attention", "max_difficulty": 3,
                    "objective": L("Sélection visuelle parmi des informations concurrentes", "الاختيار البصري بين معلومات متنافسة")},
    "follow_path": {"world": "attention", "max_difficulty": 3,
                    "objective": L("Suivre une consigne en plusieurs étapes", "اتّباع تعليمة من عدّة خطوات")},
    "sequence_recall": {"world": "memory", "max_difficulty": 3,
                        "objective": L("Retenir l'ordre d'une courte suite d'objets", "تذكّر ترتيب سلسلة قصيرة من الأشياء")},
    "memory_pairs": {"world": "memory", "max_difficulty": 3,
                     "objective": L("Retrouver des paires de cartes", "إيجاد أزواج البطاقات")},
    "shape_match": {"world": "shapes", "max_difficulty": 3,
                    "objective": L("Reconnaître une forme identique", "التعرّف على شكل مطابق")},
    "schoolbag": {"world": "village", "max_difficulty": 3,
                  "objective": L("Choisir le matériel adapté à une situation (activité simulée)", "اختيار الأدوات المناسبة لموقف (نشاط محاكاة)")},
    "story_order": {"world": "village", "max_difficulty": 3,
                    "objective": L("Remettre des événements dans un ordre logique", "ترتيب الأحداث ترتيبًا منطقيًا")},
    "connect_stars": {"world": "workshop", "max_difficulty": 3,
                      "objective": L("Relier des points dans l'ordre sur l'écran", "ربط النقاط بالترتيب على الشاشة")},
    "math_task": {"world": "treasure", "max_difficulty": 3,
                  "objective": L("Résoudre une tâche mathématique comparable sous différentes présentations",
                                 "حلّ مهمّة رياضية مماثلة بطرق عرض مختلفة")},
}

# Treasure-world presentation formats → platform representation codes (shared with the Adaptive Engine).
FORMAT_TO_REPRESENTATION = {"text": "accessible_text", "illustration": "diagram", "manipulation": "objects",
                            "audio": "audio", "steps": "step_by_step", "game": "multimodal"}
FORMATS = ["text", "illustration", "manipulation", "audio", "steps"]


def age_band(age: int | None) -> str:
    if age is None:
        return "8-10"
    if age <= 7:
        return "5-7"
    if age <= 10:
        return "8-10"
    return "11-13"


# --------------------------------------------------------------------------- vocabulary

COLORS = {
    "yellow": {"hex": "#FFD66B", "fr": {"m": "jaune", "f": "jaune"}, "ar": {"m": "الأصفر", "f": "الصفراء"}},
    "blue": {"hex": "#7EC8F5", "fr": {"m": "bleu", "f": "bleue"}, "ar": {"m": "الأزرق", "f": "الزرقاء"}},
    "red": {"hex": "#F47C6B", "fr": {"m": "rouge", "f": "rouge"}, "ar": {"m": "الأحمر", "f": "الحمراء"}},
    "green": {"hex": "#80D4B2", "fr": {"m": "vert", "f": "verte"}, "ar": {"m": "الأخضر", "f": "الخضراء"}},
    "purple": {"hex": "#B59CF0", "fr": {"m": "violet", "f": "violette"}, "ar": {"m": "البنفسجي", "f": "البنفسجية"}},
}
MARKS = {
    "star": {"fr": "avec une étoile", "ar": {"m": "الذي عليه نجمة", "f": "التي عليها نجمة"}},
    "dot": {"fr": "avec un point", "ar": {"m": "الذي عليه نقطة", "f": "التي عليها نقطة"}},
    "stripe": {"fr": "avec une rayure", "ar": {"m": "الذي عليه خطّ", "f": "التي عليها خطّ"}},
}
# French definite article + noun, gender; Arabic definite noun, gender.
NOUNS = {
    "butterfly": {"fr": ("le papillon", "m"), "ar": ("الفراشة", "f")},
    "fish": {"fr": ("le poisson", "m"), "ar": ("السمكة", "f")},
    "bird": {"fr": ("l'oiseau", "m"), "ar": ("العصفور", "m")},
    "flower": {"fr": ("la fleur", "f"), "ar": ("الزهرة", "f")},
    "ball": {"fr": ("le ballon", "m"), "ar": ("الكرة", "f")},
    "leaf": {"fr": ("la feuille", "f"), "ar": ("الورقة", "f")},
}
# Countable nouns for word problems: fr singular/plural, ar singular/dual(nom)/dual(gen)/plural.
COUNTABLE = {
    "apple": {"fr": ("pomme", "pommes"), "ar": ("تفاحة", "تفاحتان", "تفاحتين", "تفاحات")},
    "fish": {"fr": ("poisson", "poissons"), "ar": ("سمكة", "سمكتان", "سمكتين", "سمكات")},
    "star": {"fr": ("étoile", "étoiles"), "ar": ("نجمة", "نجمتان", "نجمتين", "نجمات")},
    "flower": {"fr": ("fleur", "fleurs"), "ar": ("زهرة", "زهرتان", "زهرتين", "زهرات")},
    "bird": {"fr": ("oiseau", "oiseaux"), "ar": ("عصفور", "عصفوران", "عصفورين", "عصافير")},
}
PEOPLE = [
    {"fr": "Sami", "ar": "سامي", "g": "m"}, {"fr": "Nour", "ar": "نور", "g": "f"},
    {"fr": "Adam", "ar": "آدم", "g": "m"}, {"fr": "Rania", "ar": "رانية", "g": "f"},
]
SEQUENCE_OBJECTS = {"default": ["star", "apple", "moon", "sun", "flower", "heart", "cloud", "leaf"],
                    "animals": ["cat", "fish", "bird", "rabbit", "butterfly", "turtle", "star", "flower"]}
OBJECT_LABELS = {
    "star": L("étoile", "نجمة"), "apple": L("pomme", "تفاحة"), "moon": L("lune", "قمر"), "sun": L("soleil", "شمس"),
    "flower": L("fleur", "زهرة"), "heart": L("cœur", "قلب"), "cloud": L("nuage", "سحابة"), "leaf": L("feuille", "ورقة"),
    "cat": L("chat", "قطّ"), "fish": L("poisson", "سمكة"), "bird": L("oiseau", "عصفور"), "rabbit": L("lapin", "أرنب"),
    "butterfly": L("papillon", "فراشة"), "turtle": L("tortue", "سلحفاة"), "ball": L("ballon", "كرة"),
    "math_book": L("livre de maths", "كتاب الرياضيات"), "reading_book": L("livre de lecture", "كتاب القراءة"),
    "notebook": L("cahier", "كرّاس"), "pencil": L("crayon", "قلم رصاص"), "eraser": L("gomme", "ممحاة"),
    "ruler": L("règle", "مسطرة"), "crayons": L("crayons de couleur", "أقلام تلوين"), "toy_car": L("petite voiture", "سيّارة لعبة"),
    "tablet_toy": L("console de jeu", "لعبة إلكترونية"), "pillow": L("oreiller", "وسادة"),
    "wake_up": L("Se réveiller", "الاستيقاظ"), "brush_teeth": L("Se brosser les dents", "تنظيف الأسنان"),
    "breakfast": L("Prendre le petit-déjeuner", "تناول الفطور"), "pack_bag": L("Préparer le cartable", "تجهيز المحفظة"),
    "go_school": L("Aller à l'école", "الذهاب إلى المدرسة"),
    "tree": L("l'arbre", "الشجرة"), "house": L("la maison", "المنزل"), "bridge": L("le pont", "الجسر"),
    "school": L("l'école", "المدرسة"), "fountain": L("la fontaine", "النافورة"), "garden": L("le jardin", "الحديقة"),
}
PLACES_FR_TO = {"tree": "à l'arbre", "house": "à la maison", "bridge": "au pont", "school": "à l'école",
                "fountain": "à la fontaine", "garden": "au jardin"}
SHAPES = {"circle": L("cercle", "دائرة"), "square": L("carré", "مربّع"), "triangle": L("triangle", "مثلّث"),
          "arrow": L("flèche", "سهم"), "lshape": L("forme en L", "شكل L"), "star": L("étoile", "نجمة"), "hexagon": L("hexagone", "سداسي")}


def _uid(rng: random.Random, prefix: str) -> str:
    return f"{prefix}{rng.randrange(10**6, 10**7)}"


def _labels(kind: str) -> dict:
    return OBJECT_LABELS.get(kind, L(kind, kind))


def _prefers_animals(interests: list[str]) -> bool:
    text = " ".join(interests or []).lower()
    return any(w in text for w in ("anim", "chat", "chien", "oiseau", "poisson", "حيوان", "قط", "عصفور", "سمك"))


def ar_count(n: int, noun: str, case: str = "nom") -> str:
    """Arabic number–noun agreement (digits kept as Western digits, as in Tunisian schoolbooks)."""
    sg, du_nom, du_gen, pl = COUNTABLE[noun]["ar"]
    if n == 1:
        return f"{sg} واحدة" if sg.endswith("ة") else f"{sg} واحد"
    if n == 2:
        return du_nom if case == "nom" else du_gen
    if 3 <= n <= 10:
        return f"{n} {pl}"
    return f"{n} {sg}"


def fr_count(n: int, noun: str) -> str:
    sg, pl = COUNTABLE[noun]["fr"]
    return f"{n} {sg if n == 1 else pl}"


# --------------------------------------------------------------------------- generators

Ctx = dict  # {"lang", "age", "band", "interests", "used": set[str], "audio_ok": bool}


def gen_find_object(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    n = {1: 4, 2: 6, 3: 9}[difficulty]
    kinds = list(NOUNS)
    target_kind = rng.choice(kinds)
    colors, marks = list(COLORS), list(MARKS)
    t_color, t_mark = rng.choice(colors), rng.choice(marks)
    objects = [{"id": _uid(rng, "o"), "kind": target_kind, "color": t_color, "mark": t_mark}]
    seen = {(target_kind, t_color, t_mark)}
    while len(objects) < n:
        if difficulty == 1:
            k = rng.choice([x for x in kinds if x != target_kind])
            c, m = rng.choice(colors), rng.choice(marks)
        else:  # same kind: only color AND mark identify the target (never color alone)
            k = target_kind if rng.random() < 0.8 else rng.choice(kinds)
            c = rng.choice(colors)
            m = rng.choice(marks)
            if difficulty == 3 and rng.random() < 0.5:
                c = t_color if rng.random() < 0.5 else c
                m = t_mark if c != t_color else rng.choice([x for x in marks if x != t_mark])
        if (k, c, m) in seen or (k == target_kind and c == t_color and m == t_mark):
            continue
        if difficulty == 1 and k == target_kind:
            continue
        seen.add((k, c, m))
        objects.append({"id": _uid(rng, "o"), "kind": k, "color": c, "mark": m})
    rng.shuffle(objects)
    noun, g = NOUNS[target_kind][lang]
    color_word = COLORS[t_color][lang][g]
    if lang == "fr":
        instr = f"Trouve {noun} {color_word}" + (f" {MARKS[t_mark]['fr']}" if difficulty > 1 else "") + "."
    else:
        instr = f"اعثر على {noun} {color_word}" + (f" {MARKS[t_mark]['ar'][g]}" if difficulty > 1 else "") + "."
    target_id = next(o["id"] for o in objects if o["kind"] == target_kind and o["color"] == t_color and o["mark"] == t_mark)
    return {"public": {"instruction": instr, "audio_script": instr, "objects": objects, "show_mark_cue": True},
            "expected": {"choice": target_id},
            "meta": {"displayed_objects": n, "instruction_format": "short_text+audio_optional"}}


def gen_follow_path(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    places = list(PLACES_FR_TO)
    rng.shuffle(places)
    shown = places[: max(4, difficulty + 2)]
    steps = shown[: difficulty]
    if lang == "fr":
        instr = "Va " + ", puis ".join(PLACES_FR_TO[p] for p in steps) + "."
    else:
        instr = "اذهب " + "، ثمّ ".join("إلى " + OBJECT_LABELS[p]["ar"] for p in steps) + "."
    locs = [{"id": p, "kind": p, "label": OBJECT_LABELS[p][lang]} for p in shown]
    rng.shuffle(locs)
    return {"public": {"instruction": instr, "audio_script": instr, "locations": locs, "steps_count": difficulty},
            "expected": {"sequence": steps}, "meta": {"instruction_steps": difficulty}}


def gen_sequence_recall(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    pool = SEQUENCE_OBJECTS["animals" if _prefers_animals(ctx.get("interests", [])) else "default"][:]
    rng.shuffle(pool)
    length = difficulty + 2
    seq = pool[:length]
    options = pool[: length + 2]
    rng.shuffle(options)
    instr = L("Regarde bien les objets, puis remets-les dans le même ordre.", "تذكّر ترتيب الأشياء، ثمّ أعد ترتيبها.")[lang]
    return {"public": {"instruction": instr, "audio_script": instr, "sequence": [{"kind": k, "label": _labels(k)[lang]} for k in seq],
                       "options": [{"kind": k, "label": _labels(k)[lang]} for k in options], "study_seconds": 3 + length},
            "expected": {"sequence": seq}, "meta": {"sequence_length": length, "presentation": "visual"}}


def gen_memory_pairs(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    pairs = {1: 3, 2: 4, 3: 6}[difficulty]
    pool = SEQUENCE_OBJECTS["animals"][:]
    rng.shuffle(pool)
    cards = []
    for k in pool[:pairs]:
        cards += [{"id": _uid(rng, "c"), "kind": k, "label": _labels(k)[lang]} for _ in range(2)]
    rng.shuffle(cards)
    instr = L("Retourne deux cartes pour trouver les paires d'animaux.", "اقلب بطاقتين لتجد أزواج الحيوانات.")[lang]
    return {"public": {"instruction": instr, "audio_script": instr, "cards": cards, "columns": 3 if pairs == 3 else 4},
            "expected": {"pairs": pairs}, "meta": {"grid_pairs": pairs}}


def gen_shape_match(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    if difficulty == 1:
        target_shape = rng.choice(["triangle", "square", "circle", "star", "hexagon"])
        others = rng.sample([s for s in ["triangle", "square", "circle", "star", "hexagon"] if s != target_shape], 2)
        target = {"shape": target_shape, "rotation": 0, "mirror": False, "size": "m"}
        opts = [dict(target)] + [{"shape": s, "rotation": 0, "mirror": False, "size": "m"} for s in others]
        varied = ["shape"]
    elif difficulty == 2:
        rot = rng.choice([0, 90, 180, 270])
        target = {"shape": "arrow", "rotation": rot, "mirror": False, "size": "m"}
        opts = [{"shape": "arrow", "rotation": r, "mirror": False, "size": "m"} for r in (0, 90, 180, 270)]
        varied = ["orientation"]
    else:
        rot = rng.choice([0, 90, 180, 270])
        target = {"shape": "lshape", "rotation": rot, "mirror": False, "size": "m"}
        opts = [dict(target), {"shape": "lshape", "rotation": rot, "mirror": True, "size": "m"},
                {"shape": "lshape", "rotation": (rot + 90) % 360, "mirror": False, "size": "m"},
                {"shape": "lshape", "rotation": rot, "mirror": False, "size": "s"}]
        varied = ["orientation", "mirror", "size"]
    for o in opts:
        o["id"] = _uid(rng, "s")
    target_id = next(o["id"] for o in opts if all(o[k] == target[k] for k in ("shape", "rotation", "mirror", "size")))
    rng.shuffle(opts)
    instr = L("Trouve la forme exactement pareille au modèle.", "ابحث عن الشكل المطابق تمامًا للنموذج.")[lang]
    return {"public": {"instruction": instr, "audio_script": instr, "target": target, "options": opts},
            "expected": {"choice": target_id}, "meta": {"varied_properties": varied}}


_SCHOOLBAG = {
    1: {"needed": ["notebook", "pencil"], "pool": ["notebook", "pencil", "ball", "toy_car", "pillow"],
        "situation": L("Aujourd'hui, tu vas écrire en classe.", "اليوم ستكتب في القسم.")},
    2: {"needed": ["math_book", "notebook", "pencil", "eraser", "crayons"],
        "pool": ["math_book", "notebook", "pencil", "eraser", "crayons", "ball", "toy_car"],
        "situation": L("Aujourd'hui, il y a mathématiques et dessin.", "اليوم عندك رياضيات ورسم.")},
    3: {"needed": ["math_book", "reading_book", "notebook", "pencil", "ruler"],
        "pool": ["math_book", "reading_book", "notebook", "pencil", "ruler", "crayons", "ball", "toy_car", "tablet_toy"],
        "situation": L("Aujourd'hui, il y a mathématiques avec la règle, puis lecture.", "اليوم عندك رياضيات بالمسطرة ثمّ قراءة.")},
}


def gen_schoolbag(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    spec = _SCHOOLBAG[difficulty]
    pool = spec["pool"][:]
    rng.shuffle(pool)
    instr = (L("Aide ton ami à préparer son cartable. ", "ساعد صديقك على تجهيز محفظته المدرسية. ")[lang] + spec["situation"][lang])
    return {"public": {"instruction": instr, "audio_script": instr, "items": [{"kind": k, "label": _labels(k)[lang]} for k in pool]},
            "expected": {"selected": sorted(spec["needed"])}, "meta": {"simulated_activity": True, "items_shown": len(pool)}}


def gen_story_order(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    order = {1: ["wake_up", "pack_bag", "go_school"], 2: ["wake_up", "breakfast", "pack_bag", "go_school"],
             3: ["wake_up", "brush_teeth", "breakfast", "pack_bag", "go_school"]}[difficulty]
    shown = order[:]
    while shown == order:
        rng.shuffle(shown)
    instr = L("Remets l'histoire du matin dans l'ordre.", "رتّب أحداث الصباح بالترتيب الصحيح.")[lang]
    return {"public": {"instruction": instr, "audio_script": instr, "events": [{"kind": k, "label": _labels(k)[lang]} for k in shown]},
            "expected": {"sequence": order}, "meta": {"events": len(order)}}


def gen_connect_stars(rng: random.Random, difficulty: int, ctx: Ctx, **_k) -> dict:
    lang = ctx["lang"]
    n = {1: 4, 2: 6, 3: 8}[difficulty]
    cells = [(c, r) for c in range(4) for r in range(3)]
    rng.shuffle(cells)
    pts = [{"n": i + 1, "x": 12 + c * 25 + rng.randint(-3, 3), "y": 15 + r * 32 + rng.randint(-3, 3)} for i, (c, r) in enumerate(cells[:n])]
    instr = L("Relie les étoiles dans l'ordre : 1, 2, 3…", "اربط النجوم بالترتيب: 1، 2، 3…")[lang]
    return {"public": {"instruction": instr, "audio_script": instr, "points": pts},
            "expected": {"sequence": list(range(1, n + 1))},
            "meta": {"points": n, "note": "touch/pointer interaction only — does not measure pencil grip or handwriting"}}


# --------------------------------------------------------------------- treasure (math)

def math_concept_for(age: int | None) -> str:
    return "fraction_of_quantity" if (age or 9) >= 10 else "addition_whole"


def _numbers(rng: random.Random, concept: str, difficulty: int, used: set) -> tuple[int, int, int]:
    for _ in range(60):
        if concept == "addition_whole":
            a, b = {1: (rng.randint(2, 5), rng.randint(3, 4)), 2: (rng.randint(4, 8), rng.randint(3, 6)),
                    3: (rng.randint(8, 14), rng.randint(5, 9))}[difficulty]
            ans = a + b
        else:  # fraction of quantity: a = total, b = denominator, ans = a / b (or 3/4 at difficulty 3)
            if difficulty == 1:
                b = 2
                a = rng.choice([4, 6, 8, 10, 12])
                ans = a // 2
            elif difficulty == 2:
                b = 4
                a = rng.choice([8, 12, 16, 20])
                ans = a // 4
            else:
                b = 4
                a = rng.choice([8, 12, 16])
                ans = 3 * a // 4
        key = f"{concept}:{a}:{b}"
        if key not in used:
            used.add(key)
            return a, b, ans
    return a, b, ans


def _choices(rng: random.Random, ans: int, a: int, b: int) -> list[dict]:
    cands = [ans, ans + 1, max(1, ans - 1), a, b, ans + 2]
    out: list[int] = []
    for c in cands:
        if c > 0 and c not in out:
            out.append(c)
        if len(out) == 4:
            break
    rng.shuffle(out)
    return [{"id": f"n{v}", "label": str(v)} for v in out]


def _fraction_word(lang: str, b: int, difficulty: int) -> str:
    if difficulty == 3:
        return L("les trois quarts", "ثلاثة أرباع")[lang]
    return L("la moitié", "نصف")[lang] if b == 2 else L("le quart", "ربع")[lang]


def gen_math_task(rng: random.Random, difficulty: int, ctx: Ctx, fmt: str = "text", **_k) -> dict:
    lang = ctx["lang"]
    concept = math_concept_for(ctx.get("age"))
    noun = "fish" if _prefers_animals(ctx.get("interests", [])) else rng.choice(["apple", "star", "flower"])
    person = rng.choice(PEOPLE)
    a, b, ans = _numbers(rng, concept, difficulty, ctx.setdefault("used", set()))
    name = person[lang]
    f = person["g"] == "f"
    if concept == "addition_whole":
        if lang == "fr":
            sentences = [f"{name} a {fr_count(a, noun)}.", f"{'Elle' if f else 'Il'} en reçoit {b} de plus.",
                         f"Combien de {COUNTABLE[noun]['fr'][1]} {'a-t-elle' if f else 'a-t-il'} maintenant ?"]
            short = f"Combien de {COUNTABLE[noun]['fr'][1]} en tout ?"
            steps = [f"Compte les {COUNTABLE[noun]['fr'][1]} de {name} : il y en a {a}.",
                     f"Compte celles qu'on ajoute : {b}." if COUNTABLE[noun]['fr'][0] in ("pomme", "étoile", "fleur") else f"Compte ceux qu'on ajoute : {b}.",
                     "Réunis les deux groupes et compte tout."]
            manip = f"Mets {a} {COUNTABLE[noun]['fr'][1]}, puis encore {b}, dans le panier. Combien y en a-t-il ?"
        else:
            sentences = [f"عند {name} {ar_count(a, noun)}.", f"{'حصلت' if f else 'حصل'} على {ar_count(b, noun, 'gen')} أخرى.",
                         f"كم {COUNTABLE[noun]['ar'][0]} {'عندها' if f else 'عنده'} الآن؟"]
            short = f"كم {COUNTABLE[noun]['ar'][0]} في المجموع؟"
            steps = [f"عُدّ ما عند {name}: {a}.", f"عُدّ ما أُضيف: {b}.", "اجمع المجموعتين وعُدّ الكلّ."]
            manip = f"ضع {a} في السلّة، ثمّ {b} أخرى. كم يوجد في السلّة؟"
        visual = {"type": "add_groups", "object": noun, "a": a, "b": b}
        manip_pool = a + b + 3
        op = f"{a} + {b}"
    else:
        frac = _fraction_word(lang, b, difficulty)
        if lang == "fr":
            sentences = [f"{name} a {fr_count(a, noun)}.", f"{'Elle' if f else 'Il'} en donne {frac} à son ami.",
                         f"Combien de {COUNTABLE[noun]['fr'][1]} {'donne-t-elle' if f else 'donne-t-il'} ?"]
            short = f"Combien font {frac} de {a} ?"
            steps = [f"Partage les {a} {COUNTABLE[noun]['fr'][1]} en {b} groupes égaux.", f"Compte combien il y en a dans un groupe : {a // b}.",
                     "Prends le bon nombre de groupes et compte." if difficulty == 3 else "Un groupe, c'est la réponse."]
            manip = f"Choisis {frac} des {a} {COUNTABLE[noun]['fr'][1]} et mets-les dans le panier."
        else:
            sentences = [f"عند {name} {ar_count(a, noun)}.", f"{'أعطت' if f else 'أعطى'} {frac}ها لصديق{'تها' if f else 'ه'}.",
                         f"كم {COUNTABLE[noun]['ar'][0]} {'أعطت' if f else 'أعطى'}؟"]
            short = f"كم يساوي {frac} {a}؟"
            steps = [f"وزّع {a} على {b} مجموعات متساوية.", f"عُدّ ما في مجموعة واحدة: {a // b}.",
                     "خذ العدد المطلوب من المجموعات وعُدّ." if difficulty == 3 else "مجموعة واحدة هي الجواب."]
            manip = f"اختر {frac} {a} وضعها في السلّة."
        visual = {"type": "object_groups", "object": noun if noun != "fish" else "apple", "total": a, "groups": b, "highlight_groups": 0}
        manip_pool = a
        op = f"{'3/4' if difficulty == 3 else '1/' + str(b)} × {a}"

    public: dict[str, Any] = {"format": fmt, "choices": _choices(rng, ans, a, b), "object": noun}
    if fmt == "text":
        public.update(instruction=" ".join(sentences), show_text=True)
    elif fmt == "illustration":
        public.update(instruction=short, visual=visual, show_text=True)
    elif fmt == "manipulation":
        public.update(instruction=manip, pool=manip_pool, response="count", show_text=True)
    elif fmt == "audio":
        public.update(instruction=" ".join(sentences), audio_script=" ".join(sentences), show_text=False)
    elif fmt == "steps":
        public.update(instruction=sentences[-1], steps=steps if concept == "addition_whole" or True else [],
                      context=" ".join(sentences[:-1]), show_text=True)
    if fmt != "audio":
        public["audio_script"] = public["instruction"]
    expected = {"count": ans} if fmt == "manipulation" else {"choice": f"n{ans}"}
    return {"public": public, "expected": expected,
            "meta": {"concept_id": concept, "operation": op, "numbers": [a, b], "format": fmt,
                     "scaffolding": fmt == "steps", "reading_required": fmt == "text",
                     "comparable_group": f"{concept}:d{difficulty}"}}


GENERATORS: dict[str, Callable[..., dict]] = {
    "find_object": gen_find_object, "follow_path": gen_follow_path, "sequence_recall": gen_sequence_recall,
    "memory_pairs": gen_memory_pairs, "shape_match": gen_shape_match, "schoolbag": gen_schoolbag,
    "story_order": gen_story_order, "connect_stars": gen_connect_stars, "math_task": gen_math_task,
}


def generate(game: str, difficulty: int, ctx: Ctx, rng: random.Random, fmt: str | None = None) -> dict:
    difficulty = max(1, min(GAME_META[game]["max_difficulty"], int(difficulty)))
    out = GENERATORS[game](rng, difficulty, ctx, fmt=fmt or "game")
    world = GAME_META[game]["world"]
    fmt_final = fmt if game == "math_task" else "game"
    out["meta"].update({
        "game": game, "world": world, "difficulty": difficulty, "domain": WORLD_BY_ID[world]["domain"],
        "objective": GAME_META[game]["objective"], "format": fmt_final,
        "representation": FORMAT_TO_REPRESENTATION.get(fmt_final, "multimodal"),
        "concept_id": out["meta"].get("concept_id") or f"assessment.{game}",
    })
    return out


# --------------------------------------------------------------------- evaluation

def evaluate(game: str, expected: dict, answer: dict | None) -> tuple[bool | None, dict]:
    """Deterministic correctness + structured details. Returns (is_correct, details)."""
    if not answer:
        return None, {}
    if "choice" in expected:
        return str(answer.get("choice")) == str(expected["choice"]), {}
    if "count" in expected:
        try:
            return int(answer.get("count", -1)) == int(expected["count"]), {"given": answer.get("count")}
        except (TypeError, ValueError):
            return False, {}
    if "sequence" in expected:
        exp = [str(x) for x in expected["sequence"]]
        got = [str(x) for x in (answer.get("sequence") or [])]
        correct_pos = sum(1 for i, x in enumerate(got[: len(exp)]) if x == exp[i])
        omitted = [x for x in exp if x not in got]
        order_errors = sum(1 for i, x in enumerate(got[: len(exp)]) if x != exp[i] and x in exp)
        completed_steps = 0
        for i, x in enumerate(exp):
            if i < len(got) and got[i] == x:
                completed_steps += 1
            else:
                break
        details = {"correct_positions": correct_pos, "omitted": omitted, "order_errors": order_errors,
                   "completed_steps": completed_steps, "expected_length": len(exp)}
        if game == "connect_stars":
            details["interaction_errors"] = int(answer.get("interaction_errors", 0) or 0)
        return got == exp, details
    if "selected" in expected:
        exp = set(expected["selected"])
        got = set(answer.get("selected") or [])
        return got == exp, {"appropriate": sorted(got & exp), "missed": sorted(exp - got), "unnecessary": sorted(got - exp)}
    if "pairs" in expected:
        found = int(answer.get("pairs_found", 0) or 0)
        return found >= int(expected["pairs"]), {"pairs_found": found, "flips": int(answer.get("flips", 0) or 0),
                                                 "repeated_selections": int(answer.get("repeated_selections", 0) or 0)}
    return None, {}
