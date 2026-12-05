# Riso-Dossiê · Risograph Dossier — Style Prompt

> A case file printed on a stencil duplicator: sheets of evidence lying on a dark desk, three spot inks, typewriter labels, a yellow highlighter running over the words of the law, pen circles and rubber stamps. The camera travels across the desk from sheet to sheet.
> Made for the Escola do Parlamento (CMSP): explainers about rules, institutions and public records.

## 1. Essence, and what it is not
- **Every idea is a sheet.** One numbered page per beat ("FL. 07"), with a typed header rule and two punch holes. Nothing floats on the desk without paper under it.
- **The law is shown, not paraphrased.** A short legible fragment of the article, greeked lines around it, and a highlighter band that arrives before the eye does.
- **Three hands.** Blue = the printed record (text, institutions, maps). Yellow = the highlighter and whatever belongs to the federal level. Coral = the investigator's hand: circles, arrows, stamps, question marks.
- **Riso rules still hold**: flat shapes, no outlines except ruled boxes, halftone tints, misregistration, at most two plates per area.
- **Neutral by design**: no party colours, no photographs of people (dossier cards use a silhouette), party names in type only.
Not a flat infographic (the paper, the desk and the registration are the look), not a true-crime board (no string, no photos, no red thread), not Risograph Print (that style has a small figure in a large world; this one has documents).

## 2. Materials & rendering
Same pipeline as Risograph Print (`riso.js`: one RGB canvas, a channel per plate, WebGL print pass). Desk = solid blue + 30 % coral with a faint coral cutting-mat grid every 390 px (gives parallax to the glide). Sheet = paper knockout 960×1168 in a 1080×1920 frame, shadow = blue + coral solid offset (20, 24), tilted ±1°. Subtitles sit on the desk under the sheet.

## 3. Colour logic
Blue `#2E4884`, Yellow `#F7BE28`, Coral `#EE6052`, paper `#F6F0E4`. Yellow never carries text on paper; it is a band under blue text (overprint) or a filled box with blue text. Coral never fills large areas: lines, stamps, one figure.

## 4. Type & subtitles
Bricolage Grotesque 800 for the one big word per sheet; Courier Prime for records, labels and law text (bold 700, 36–42 px for legible fragments); Jost 600 48 px for subtitles on a paper strip. Law fragments stay under 15 words; the rest is greeked.

## 5. Motion
Content on twos. Stamps land on a registration kick. Highlighter bands grow left to right in ~0.5 s per line. Pen circles draw in ~0.6 s.

## 6. Camera
The desk is one world; sheets are laid out in a snake of three columns. The camera rests square on a sheet, then glides to the next in 1 s (ease in-out, zoom dips to 0.86 mid-glide), rendered on ones. A second sheet may slide in over the first instead of a glide.

## 7. Sound
Dry and close: paper slide on each glide, highlighter hiss, stamp thump, typewriter ticks for lists. Score: sparse marimba ostinato in a minor key, muted bass pulse, shaker; silences before the title stamp and before the answer.

## 8. Native moves
Highlighter-first reading · the stamp as verdict (NÃO, SUPLENTE, PODE VOLTAR) · empty seat as dashed outline, filled seat as solid ink · map sheet with a dashed route between pins · two cases stacked on one sheet for comparison · greeked text that keeps the page honest about how much law there is.

## 9. Pitfalls
A filled stamp needs paper-white text. Stamps must not cover names. Seven list cards is the most a sheet holds above the subtitle zone. Spell acronyms for the TTS. Check every legal fragment against the official text and keep a FACTS.md.

## 10. Variation space
Other sheets worth building: a bill's path as stations on one long strip; a budget table with highlighted rows; a street map sheet of São Paulo; a voting panel; an archive scan under the highlighter.
