-- =====================================================================
-- Reference seed data (fictional demo / team-authored, NOT official textbooks).
-- Users & children are created by backend/scripts/seed_demo.py via the
-- Supabase Admin API so that it works on both local and cloud projects.
-- =====================================================================

-- ---------- Knowledge graph seed (expert-reviewable, 19 concepts) ----------
insert into public.educational_concepts (id, label_fr, label_ar, grade, subject, chapter, description, learning_objective, difficulty_min, difficulty_max) values
('counting', 'Dénombrer des objets', 'عدّ الأشياء', '4e année primaire', 'Mathématiques', 'Nombres', 'Compter une collection d''objets en associant un nombre à chaque objet.', 'Dénombrer une collection jusqu''à 100.', 1, 2),
('addition_whole', 'Addition de nombres entiers', 'جمع الأعداد', '4e année primaire', 'Mathématiques', 'Opérations', 'Additionner deux nombres entiers.', 'Calculer une somme de deux nombres.', 1, 3),
('subtraction_whole', 'Soustraction de nombres entiers', 'طرح الأعداد', '4e année primaire', 'Mathématiques', 'Opérations', 'Soustraire un nombre entier d''un autre.', 'Calculer une différence.', 1, 3),
('multiplication_facts', 'Tables de multiplication', 'جدول الضرب', '4e année primaire', 'Mathématiques', 'Opérations', 'Connaître et utiliser les produits des tables.', 'Utiliser les tables de 2 à 10.', 1, 3),
('division_sharing', 'Division comme partage', 'القسمة كتوزيع', '4e année primaire', 'Mathématiques', 'Opérations', 'Partager une quantité en groupes égaux.', 'Partager une collection en parts égales et trouver la taille d''une part.', 1, 3),
('equal_parts', 'Parts égales', 'أجزاء متساوية', '4e année primaire', 'Mathématiques', 'Fractions', 'Reconnaître un partage en parts de même taille.', 'Reconnaître si un tout est partagé en parts égales.', 1, 2),
('half_and_quarter', 'Moitié et quart', 'النصف والربع', '4e année primaire', 'Mathématiques', 'Fractions', 'Comprendre la moitié et le quart d''un tout.', 'Identifier la moitié et le quart d''une forme.', 1, 2),
('unit_fraction', 'Fraction unitaire', 'الكسر الأحادي', '4e année primaire', 'Mathématiques', 'Fractions', 'Une part parmi n parts égales (1/n).', 'Nommer une fraction unitaire.', 1, 2),
('numerator_denominator_roles', 'Numérateur et dénominateur', 'البسط والمقام', '4e année primaire', 'Mathématiques', 'Fractions', 'Le dénominateur indique le nombre de parts, le numérateur le nombre de parts prises.', 'Expliquer le rôle du numérateur et du dénominateur.', 1, 2),
('fraction_meaning', 'Sens de la fraction', 'معنى الكسر', '4e année primaire', 'Mathématiques', 'Fractions', 'Comprendre a/b comme a parts parmi b parts égales.', 'Identifier une fraction représentée.', 1, 3),
('fraction_reading_writing', 'Lire et écrire une fraction', 'قراءة الكسر وكتابته', '4e année primaire', 'Mathématiques', 'Fractions', 'Lire et écrire une fraction en chiffres et en lettres.', 'Lire et écrire des fractions simples.', 1, 2),
('fraction_representation', 'Représenter une fraction', 'تمثيل الكسر', '4e année primaire', 'Mathématiques', 'Fractions', 'Colorier ou dessiner une fraction donnée.', 'Représenter une fraction par un schéma.', 1, 3),
('fraction_comparison_same_denominator', 'Comparer des fractions (même dénominateur)', 'مقارنة الكسور', '4e année primaire', 'Mathématiques', 'Fractions', 'Comparer deux fractions de même dénominateur.', 'Comparer deux fractions de même dénominateur.', 2, 3),
('equivalent_fractions', 'Fractions égales', 'الكسور المتكافئة', '4e année primaire', 'Mathématiques', 'Fractions', 'Reconnaître que deux fractions représentent la même quantité.', 'Reconnaître des fractions égales simples (1/2 = 2/4).', 2, 4),
('fraction_of_quantity', 'Fraction d''une quantité', 'كسر من كمية', '4e année primaire', 'Mathématiques', 'Fractions', 'Calculer a/b d''une quantité : partager en b, puis prendre a parts.', 'Calculer la fraction d''une quantité (ex. 3/4 de 12).', 2, 4),
('fraction_addition_same_denominator', 'Additionner des fractions (même dénominateur)', 'جمع الكسور', '4e année primaire', 'Mathématiques', 'Fractions', 'Additionner deux fractions de même dénominateur.', 'Additionner des fractions de même dénominateur.', 2, 4),
('fraction_subtraction_same_denominator', 'Soustraire des fractions (même dénominateur)', 'طرح الكسور', '4e année primaire', 'Mathématiques', 'Fractions', 'Soustraire deux fractions de même dénominateur.', 'Soustraire des fractions de même dénominateur.', 2, 4),
('word_problem_one_step', 'Problème à une étape', 'مسألة بخطوة واحدة', '4e année primaire', 'Mathématiques', 'Résolution de problèmes', 'Résoudre un problème simple avec une opération.', 'Choisir et effectuer une opération pour résoudre un problème.', 1, 3),
('word_problem_fraction', 'Problème avec des fractions', 'مسألة بالكسور', '4e année primaire', 'Mathématiques', 'Résolution de problèmes', 'Résoudre un problème utilisant une fraction d''une quantité.', 'Résoudre un problème simple utilisant une fraction.', 2, 4);

-- PREREQUISITE: source must be understood before target. SIMILAR_TO: related / commonly confused.
insert into public.concept_relationships (source_concept_id, target_concept_id, relationship, rationale, reviewed_by_expert) values
('counting', 'equal_parts', 'PREREQUISITE', 'Vérifier l''égalité des parts suppose de dénombrer.', false),
('counting', 'addition_whole', 'PREREQUISITE', 'L''addition prolonge le comptage.', false),
('addition_whole', 'subtraction_whole', 'PREREQUISITE', 'La soustraction s''appuie sur la compréhension de l''addition.', false),
('counting', 'multiplication_facts', 'PREREQUISITE', 'Les produits s''appuient sur le comptage par groupes.', false),
('multiplication_facts', 'division_sharing', 'PREREQUISITE', 'Le partage en groupes égaux mobilise les tables.', false),
('equal_parts', 'half_and_quarter', 'PREREQUISITE', 'Moitié et quart sont des partages en parts égales.', false),
('half_and_quarter', 'unit_fraction', 'PREREQUISITE', 'La fraction unitaire généralise moitié et quart.', false),
('unit_fraction', 'numerator_denominator_roles', 'PREREQUISITE', 'Le rôle du dénominateur se comprend d''abord avec 1/n.', false),
('numerator_denominator_roles', 'fraction_meaning', 'PREREQUISITE', 'a/b suppose de distinguer le nombre de parts et les parts prises.', false),
('fraction_meaning', 'fraction_reading_writing', 'PREREQUISITE', 'Lire une fraction suppose d''en comprendre le sens.', false),
('fraction_meaning', 'fraction_representation', 'PREREQUISITE', 'Représenter suppose de comprendre a parts parmi b.', false),
('fraction_meaning', 'fraction_comparison_same_denominator', 'PREREQUISITE', 'Comparer suppose de comprendre le numérateur.', false),
('fraction_representation', 'equivalent_fractions', 'PREREQUISITE', 'Les fractions égales se découvrent par des représentations.', false),
('division_sharing', 'fraction_of_quantity', 'PREREQUISITE', 'Calculer 3/4 de 12 commence par partager 12 en 4.', false),
('fraction_meaning', 'fraction_of_quantity', 'PREREQUISITE', 'Prendre 3 parts sur 4 suppose le sens de la fraction.', false),
('fraction_meaning', 'fraction_addition_same_denominator', 'PREREQUISITE', 'Additionner des parts suppose le sens de la fraction.', false),
('addition_whole', 'fraction_addition_same_denominator', 'PREREQUISITE', 'On additionne les numérateurs.', false),
('subtraction_whole', 'fraction_subtraction_same_denominator', 'PREREQUISITE', 'On soustrait les numérateurs.', false),
('fraction_meaning', 'fraction_subtraction_same_denominator', 'PREREQUISITE', 'Retirer des parts suppose le sens de la fraction.', false),
('addition_whole', 'word_problem_one_step', 'PREREQUISITE', 'Un problème simple mobilise une opération connue.', false),
('subtraction_whole', 'word_problem_one_step', 'PREREQUISITE', 'Un problème simple mobilise une opération connue.', false),
('word_problem_one_step', 'word_problem_fraction', 'PREREQUISITE', 'Comprendre un énoncé avant d''y ajouter une fraction.', false),
('fraction_of_quantity', 'word_problem_fraction', 'PREREQUISITE', 'Le problème utilise la fraction d''une quantité.', false),
('fraction_of_quantity', 'division_sharing', 'SIMILAR_TO', 'Souvent confondus : partager en 4 n''est pas prendre 3/4.', false),
('fraction_addition_same_denominator', 'fraction_subtraction_same_denominator', 'SIMILAR_TO', 'Procédures proches, sens opposé.', false),
('fraction_comparison_same_denominator', 'equivalent_fractions', 'SIMILAR_TO', 'Comparer et reconnaître l''égalité sont liés.', false),
('fraction_reading_writing', 'numerator_denominator_roles', 'SIMILAR_TO', 'L''écriture a/b est souvent inversée.', false),
('multiplication_facts', 'addition_whole', 'SIMILAR_TO', 'La multiplication comme addition répétée.', false);

-- ---------- Resource library (team-authored demo resources, not official) -----
insert into public.curriculum_resources (kind, title, grade, subject, chapter, concept_id, learning_objective, difficulty, language, content, source_name, source_reference, usage_permission) values
('approved_resource', 'Partager en parts égales', '4e année primaire', 'Mathématiques', 'Fractions', 'equal_parts', 'Reconnaître si un tout est partagé en parts égales.', 1, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"Un tout est partagé en parts égales quand toutes les parts ont la même taille."},{"heading":"Je m''entraîne","body":"Observe chaque figure et dis si les parts sont égales."}],"visual":{"type":"fraction_bar","parts":4,"shaded":0}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-01', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'Le sens de la fraction', '4e année primaire', 'Mathématiques', 'Fractions', 'fraction_meaning', 'Identifier une fraction représentée.', 1, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"Dans 3/4, le 4 dit en combien de parts égales on partage. Le 3 dit combien de parts on prend."},{"heading":"Exemple","body":"La barre est partagée en 4 parts égales. 3 parts sont coloriées : c''est 3/4."}],"visual":{"type":"fraction_bar","parts":4,"shaded":3}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-02', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'Fraction d''une quantité', '4e année primaire', 'Mathématiques', 'Fractions', 'fraction_of_quantity', 'Calculer la fraction d''une quantité (ex. 3/4 de 12).', 2, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"Pour calculer 3/4 de 12 : je partage 12 en 4 groupes égaux (3 dans chaque groupe), puis je prends 3 groupes : 3 + 3 + 3 = 9."},{"heading":"Méthode","body":"1. Je partage en parts égales (dénominateur). 2. Je compte une part. 3. Je prends le nombre de parts du numérateur."}],"visual":{"type":"object_groups","object":"apple","total":12,"groups":4,"highlight_groups":3}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-03', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'Partager une quantité', '4e année primaire', 'Mathématiques', 'Opérations', 'division_sharing', 'Partager une collection en parts égales et trouver la taille d''une part.', 1, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"Partager 12 pommes entre 4 enfants : chaque enfant reçoit 3 pommes."}],"visual":{"type":"object_groups","object":"apple","total":12,"groups":4,"highlight_groups":0}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-04', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'Additionner des fractions', '4e année primaire', 'Mathématiques', 'Fractions', 'fraction_addition_same_denominator', 'Additionner des fractions de même dénominateur.', 2, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"1/5 + 2/5 = 3/5 : on garde le même nombre de parts (5) et on additionne les parts prises."}],"visual":{"type":"fraction_bar","parts":5,"shaded":3}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-05', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'Problèmes avec des fractions', '4e année primaire', 'Mathématiques', 'Résolution de problèmes', 'word_problem_fraction', 'Résoudre un problème simple utilisant une fraction.', 3, 'fr',
 '{"sections":[{"heading":"Je découvre","body":"Je lis l''énoncé. Je cherche le tout et la fraction. Je calcule la fraction du tout."}],"visual":{"type":"object_groups","object":"pencil","total":8,"groups":4,"highlight_groups":1}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-FR-06', 'Ressource de démonstration — CC BY 4.0, non officielle'),
('approved_resource', 'معنى الكسر', '4e année primaire', 'Mathématiques', 'Fractions', 'fraction_meaning', 'Identifier une fraction représentée.', 1, 'ar',
 '{"sections":[{"heading":"أكتشف","body":"في الكسر 3/4، العدد 4 يعني عدد الأجزاء المتساوية، والعدد 3 يعني عدد الأجزاء المأخوذة."}],"visual":{"type":"fraction_bar","parts":4,"shaded":3}}',
 'Équipe pédagogique du projet (démonstration)', 'Fiche DEMO-AR-01', 'Ressource de démonstration — CC BY 4.0, non officielle');

insert into public.resource_chunks (resource_id, concept_id, position, content)
select r.id, r.concept_id, s.ordinality - 1, (s.value ->> 'heading') || ' — ' || (s.value ->> 'body')
from public.curriculum_resources r, jsonb_array_elements(r.content -> 'sections') with ordinality s;

-- ---------- Assessment adventure items (fractions) ---------------------------
-- Two comparable items per mission; the session picks one per mission and shuffles mission order.
insert into public.assessment_items (id, concept_id, mission, representation, response_type, difficulty, content, expected_answer) values
('A1', 'fraction_meaning', 'A', 'accessible_text', 'choice', 1,
 '{"instruction_fr":"Une pizza est coupée en 4 parts égales. Léa mange 1 part. Quelle fraction de la pizza Léa a-t-elle mangée ?","instruction_ar":"قُسّمت بيتزا إلى 4 أجزاء متساوية. أكلت ليلى جزءًا واحدًا. ما الكسر الذي أكلته؟","audio_script_fr":"Une pizza est coupée en quatre parts égales. Léa mange une part. Quelle fraction de la pizza Léa a-t-elle mangée ?","audio_script_ar":"قُسّمت بيتزا إلى أربعة أجزاء متساوية. أكلت ليلى جزءًا واحدًا. ما الكسر الذي أكلته؟","choices":[{"id":"a","label":"1/4"},{"id":"b","label":"1/2"},{"id":"c","label":"4/1"}]}',
 '{"choice":"a"}'),
('A2', 'fraction_meaning', 'A', 'accessible_text', 'short_answer', 1,
 '{"instruction_fr":"Un gâteau est partagé en 3 parts égales. Sami prend 2 parts. Écris la fraction du gâteau prise par Sami.","instruction_ar":"قُسّمت كعكة إلى 3 أجزاء متساوية. أخذ سامي جزأين. اكتب الكسر.","audio_script_fr":"Un gâteau est partagé en trois parts égales. Sami prend deux parts. Écris la fraction du gâteau prise par Sami.","audio_script_ar":"قُسّمت كعكة إلى ثلاثة أجزاء متساوية. أخذ سامي جزأين. اكتب الكسر.","placeholder":"ex. 1/2"}',
 '{"text":["2/3"]}'),
('B1', 'fraction_meaning', 'B', 'diagram', 'choice', 1,
 '{"instruction_fr":"Regarde la barre. Quelle fraction est coloriée ?","instruction_ar":"انظر إلى الشريط. ما الكسر الملوّن؟","audio_script_fr":"Regarde la barre. Quelle fraction est coloriée ?","audio_script_ar":"انظر إلى الشريط. ما الكسر الملوّن؟","visual":{"type":"fraction_bar","parts":4,"shaded":3},"choices":[{"id":"a","label":"1/4"},{"id":"b","label":"3/4"},{"id":"c","label":"4/3"}]}',
 '{"choice":"b"}'),
('B2', 'fraction_meaning', 'B', 'diagram', 'tap_region', 1,
 '{"instruction_fr":"Touche les parts pour colorier 2 parts sur 5.","instruction_ar":"المس الأجزاء لتلوين جزأين من 5.","audio_script_fr":"Touche les parts pour colorier deux parts sur cinq.","audio_script_ar":"المس الأجزاء لتلوين جزأين من خمسة.","visual":{"type":"fraction_bar","parts":5,"shaded":0}}',
 '{"count":2}'),
('C1', 'fraction_of_quantity', 'C', 'objects', 'count_objects', 1,
 '{"instruction_fr":"Voici 8 pommes. Choisis la moitié des pommes.","instruction_ar":"هذه 8 تفاحات. اختر نصف التفاحات.","audio_script_fr":"Voici huit pommes. Choisis la moitié des pommes.","audio_script_ar":"هذه ثماني تفاحات. اختر نصف التفاحات.","visual":{"type":"objects","object":"apple","count":8}}',
 '{"count":4}'),
('C2', 'fraction_of_quantity', 'C', 'objects', 'drag_drop', 1,
 '{"instruction_fr":"Voici 6 étoiles. Mets un tiers des étoiles dans le panier.","instruction_ar":"هذه 6 نجوم. ضع ثلث النجوم في السلة.","audio_script_fr":"Voici six étoiles. Mets un tiers des étoiles dans le panier.","audio_script_ar":"هذه ست نجوم. ضع ثلث النجوم في السلة.","visual":{"type":"objects","object":"star","count":6}}',
 '{"count":2}'),
('D1', 'fraction_meaning', 'D', 'audio', 'choice', 1,
 '{"instruction_fr":"Écoute l''histoire, puis choisis la bonne fraction.","instruction_ar":"استمع إلى القصة ثم اختر الكسر الصحيح.","audio_script_fr":"Je coupe une pomme en deux parts égales. Je garde une part. Quelle fraction de la pomme je garde ?","audio_script_ar":"أقطع تفاحة إلى جزأين متساويين. أحتفظ بجزء واحد. ما الكسر الذي أحتفظ به؟","audio_primary":true,"choices":[{"id":"a","label":"2/1"},{"id":"b","label":"1/3"},{"id":"c","label":"1/2"}]}',
 '{"choice":"c"}'),
('D2', 'fraction_meaning', 'D', 'audio', 'choice', 1,
 '{"instruction_fr":"Écoute l''histoire, puis choisis la bonne fraction.","instruction_ar":"استمع إلى القصة ثم اختر الكسر الصحيح.","audio_script_fr":"Une tablette de chocolat a cinq carrés égaux. J''en mange deux. Quelle fraction de la tablette ai-je mangée ?","audio_script_ar":"لوح شوكولاتة فيه خمسة مربعات متساوية. أكلت مربعين. ما الكسر الذي أكلته؟","audio_primary":true,"choices":[{"id":"a","label":"2/5"},{"id":"b","label":"5/2"},{"id":"c","label":"3/5"}]}',
 '{"choice":"a"}');
