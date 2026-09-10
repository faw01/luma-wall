# Rules

These are the rules two or more public anti-slop catalogs agreed on, plus owner calls from unslop and technical-writing. Read this after `scripts/scan.py`. Do not paste this file into a draft.

Findings are signals. They are not a hiring or integrity call. Wordiness is not authorship.

## Hard rules

- Invent nothing. Names, numbers, dates, quotes, and citations stay. Flag a hypothetical. Do not fill it in.
- Flag clusters. One tell is not proof.
- Detect vs rewrite: flag quotes, code, tables, and attributed text. Do not rewrite them.
- Subtract and sharpen. Keep the writer's words. When unsure, leave it.
- Portability test: if the sentence could move to another subject unchanged, cut it or name the thing it is about.
- Each sentence states a claim, an example, a constraint, a number, or a next step.
- False agency is a tell. Data does not tell us. Name a person or drop the claim.
- Do not add slang, typos, or jokes to sound human. Do not inject a fake I, invented specifics, manufactured stakes, or performed candor.
- Scripts are signals. Report "tool X returned Y." Never write "this is human."
- Do not print this file in the rewrite.

## Kill list

Drop these words when they are decoration. Keep a domain sense (a robust estimator, a Realm database, landscape orientation).

delve, tapestry, testament, landscape (figurative), pivotal, crucial, leverage, utilize, seamless, robust, vibrant, groundbreaking, foster, underscore, multifaceted, nestled, realm, synergy, transformative, unpack, supercharge

## Kill frames

Cut these scaffolds. State the point.

- it's worth noting / it is important to note
- let's dive in / let's unpack
- not just X but Y / not X, it's Y
- I hope this helps / great question / of course
- at its core / the real question is
- in today's landscape / in a world where
- here's the thing / let that sink in
- in conclusion / ultimately / to sum up
- despite these challenges
- from beginners to experts / whether you're a founder, marketer, or creator
- serves as / stands as / boasts
- empty -ing tails: highlighting, ensuring, showcasing, fostering
- chatbot closers and sycophancy

## House style

- Do not force threes. Use the natural count.
- Do not cycle synonyms. Repeat the same term.
- Cut filler. `in order to` is `to`. `due to the fact that` is `because`.
- Use one name per thing. Write the real symbol, path, or command.
- Use the plain word. Drop simply, easy, and quickly when they add no constraint.
- Prefer `is` and `has` over dressed-up copulas.
- Use sentence-case headings. Do not bold every noun. Use straight quotes. Do not add decorative emoji.
- Name the mechanism or the number instead of the vibe.
- Prefer active voice. Keep passive in policy or legal text, or when the actor is unknown.
- Cut empty `-ly` crutches. Keep an earned adverb.
- How-to files address the reader in the present tense, one thought per sentence. An em dash becomes a period.

## Carve-outs

- Quotes, code fences, tables, titles, and attributed text are flag-only.
- Leave list-item dashes and sample text that already uses dashes.
- A long sentence is not a tell.
- Technical terms of art stay when they name a real thing.
- Earned fragments stay in personal prose. How-to and reference use complete sentences.

## Owner calls (disagreements)

Public catalogs disagree. deslop picks one side so the agent does not switch calls mid-task.

| Fight | Call |
| --- | --- |
| Em dashes | Period in new prose. Do not rewrite dashes in quotes, tables, list items, or samples. |
| Soul / persona | Match the draft's genre. Do not inject a persona. How-to stays dry. |
| Fragments | Complete sentences in how-to and reference. Leave earned fragments in personal prose. |
| Semicolons | Period. |
| Scores | Print findings. Do not score the rewrite. Do not chase slopscore or a 35/50 rubric. Two passes, then stop. |
| All adverbs | Cut empty crutches. Keep earned ones. |
| Wh- openers | Flag. Do not kill. |
| Active voice | Prefer it. Keep passive where the genre needs it. |
| Restructure | Phrasing only unless a heading or list is the tell. Changing more than about a fifth of the draft without cause is a warning. |
| Kill vs flag | The kill list and kill frames are cuts. Other hits are flags. |

## Leave out of SKILL.md

Leave out full Diátaxis teaching, STE dictionaries, Google typography catalogs, 41-pattern and 53-pattern inventories, "pick the 2nd or 3rd word," "who wrote this must name a person," five-axis rubrics, and source/inference/placeholder labels. Those need judgment. They do not belong in the always-loaded file.
