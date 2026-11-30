# Content file format (one file per CEFR level: A1.json ... C2.json)

Learner: adult Spanish speaker from Colombia. Natural, modern English (how real people talk), exact difficulty of the level.
Interests to use in examples where natural: tech, celebrity gossip (farándula), football, music, series/movies, video games, money, travel, food.
All Spanish must be natural Colombian-neutral Spanish with correct accents.

Top-level JSON object:
{
 "level": "A1",
 "units": [ 9 unit objects, in the given syllabus order ],
 "chismes": [ 4 chisme objects ],
 "exam": { "items": [ exam items ] }
}

## unit
{
 "id": "A1-1", "stage": 0|1|2,   // units 1-3 stage 0 (words & phrases), 4-6 stage 1 (conversations), 7-9 stage 2 (longer texts)
 "title": "exact syllabus title (Spanish)",
 "tip_es": "clear explanation in Spanish of the grammar/usage, 60-110 words, with 2-3 mini examples like 'I am → yo soy'",
 "vocab": [ {"en":"...","es":"..."} x 10 ],
 "exercises": [ 16 exercises ]
}
Exercise mix per unit (16): stage 0 → mostly listen, choose, fill, order, speak, dictation, translate (+1 dialog).
stage 1 → at least 5 dialog, plus order, speak, translate, listen, fill, dictation.
stage 2 → at least 3 read (texts sized for the level: A1 40-60 words, A2 60-90, B1 90-130, B2 130-170, C1 170-220, C2 200-260), plus translate, speak, fill, dictation, choose; from B1 up add exactly 1 write.
Every unit: at least 3 speak, 2 dictation, 2 fill. Every exercise must practise the unit's topic.

Exercise shapes (exact keys; "answer" is the 0-based index of the correct option; put the correct option at a RANDOM index, not always 0):
{"type":"listen","en":"sentence","options_es":["4 Spanish meanings"],"answer":N}
{"type":"choose","q_es":"question in Spanish","options":["4 English options"],"answer":N}
{"type":"fill","en_blank":"sentence with ___ for one missing word or short phrase","es":"Spanish translation of full sentence","options":["4"],"answer":N}
{"type":"order","en":"sentence of 4-10 words, no commas","es":"translation"}
{"type":"speak","en":"sentence to pronounce","es":"translation"}
{"type":"dictation","en":"short sentence the learner hears and types","es":"translation"}
{"type":"translate","es":"Spanish sentence","accepted":["3-5 valid English translations incl. contractions and common variants"]}
{"type":"dialog","context":[{"who":"Name","en":"line"}, ... 1-3 lines],"you_es":"what the learner must say, in Spanish","accepted":["3-5 valid English replies"]}
{"type":"read","text":"English text","q":"question in English","options":["4"],"answer":N}
{"type":"write","task_es":"writing task in Spanish","min_words":N,"model":"a model answer in English"}

Distractors must be plausible but clearly wrong for someone who knows the topic. No ambiguous items.

## chisme (gossip-style story, "Okay, so... I've got some tea for you")
{"topic":"Tecnología|Farándula|Fútbol y deportes|Música|Series y cine|Videojuegos|Negocios y plata|Viajes|Comida|Ciencia",
 "title":"Spanish title","text":"English story at level length (A1 60, A2 100, B1 150, B2 200, C1 260, C2 320 words), told like a gossipy friend, about REAL, well-known, verifiable facts (history of a company, a famous true anecdote, a record, a scandal that is public record). No invented claims about real people.",
 "es":"Spanish translation","keywords":[{"en":"word or phrase exactly as it appears in text","es":"..."} x 6],
 "questions":[ 2 choose, 1 read (text = key sentence of story), 1 speak, 1 dialog (opinion) ] }
Use 4 different topics across the 4 chismes.

## exam (certifies the level, covers all 9 units)
items: 3 listen, 2 read, 3 fill, 1 translate, 1 dialog, 1 speak, and from A2 up 1 write. Difficulty exactly at level.

Output: valid JSON only (no comments, no trailing commas). Validate with: python3 -c "import json;json.load(open('FILE'))"
