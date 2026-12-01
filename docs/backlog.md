# Backlog

Improvements found while using the app.

## Status (2026-11-18, version 0.2.0)

All items below are implemented on master with the decisions approved on 2026-11-18. Still waiting for a manual check in the real app:

- Item 0: no real reproduction of the startup error; errors now go to `%APPDATA%\Transcriptor\logs\main.log`.
- Item 2: Esc with the real keyboard hook.
- Item 14: real Groq replies from Vinh Giang; ElevenLabs voice is "coming soon".
- Item 15: Notetaker in a real Meet/Zoom call (system audio through loopback, echo without headphones).
- Item 16: the first real update from Settings.

## 1. Sidebar: group by topic

- Group "Dictation and text": Dictation, Dictionary, Snippets, Style, Transforms (everything that touches the text that gets pasted).
- Group "Self-improvement": Insights, Coach, Practice.
- Notetaker (coming soon) stays outside the groups or at the end.
- Decide the group names and whether the sidebar shows group titles.

## 2. Dictation: cancel with Esc

- Pressing Esc while recording cancels the audio: nothing is transcribed or pasted.
- Decide: a global Esc (can conflict with other apps) or only while the overlay pill is visible.

## 3. Coach: changing the weekly focus

- Today "Replace current focus" replaces an active focus without asking.
- Proposed: when a focus is active, show a confirmation ("Replace the focus of the week in progress?") with confirm and cancel.
- Alternative: block the change until the 7-day focus ends. Pick one.

## 4. Coach: show when the latest review was updated

- When a new review is generated, the text changes without a visible signal.
- Show the review date and a note such as "updated at {time}" in the "Latest review" block.

## 5. Coach: stronger headings

- Section titles ("Focus of the week", "Latest review") bigger and bold, with stronger contrast or the accent color. Color not chosen yet.
- Sub-headings inside a review ("Vs previous review", "Suggestions", "Alternatives", "Tips") also need more weight; today they get lost in the body text.

## 6. Practice: score evolution chart per set

- On a set's page (for example "Fullstack Interview", score 60), add a small chart of the scores over time, to see whether they are going up or down.

## 7. Practice: dates on question scores

- On a question's page, the list of scores (for example 58 and 61) has no dates.
- Show the date of each attempt, below or beside the score, so progress is visible.

## 8. Practice: reorganize the feedback

- The "How to improve" card has faint headings and a lot of information.
- Current content: structure, missing topics, adjustments, questions to ask yourself, timing, summary, score out of 100, five criteria, strengths, fixes, voice metrics, your answer, example answer.
- Proposed: the most important items first (score and summary, then two or three main actions), and the rest in collapsible blocks.
- The user wants to read everything, but needs to know what to look at first. The final order is not decided yet.

## 9. Practice: one card per set

- In the sets list, each set should have its own card. Today two sets ("Fullstack Interview" and "Interview in English") appear grouped together.

## 10. Practice: target time in the question list

- In a set's question list, show the target time (for example 90 s) next to the score, edit and delete buttons.

## 11. Transforms: flag transforms without a shortcut

- A transform without a shortcut key (for example "Prompt Engineer") should show a small tag.
- Suggested text: "No shortcut". Not confirmed.

## 12. Practice: edit documents inside the set

- The set page only shows the linked document names (for example "Documents: Resume").
- Proposed: edit the document text directly from the set page, instead of going to the Documents tab.

## 13. Practice: per-set evaluator prompt

- The prompt the AI uses to score an answer is fixed in the code.
- Question: should each set have its own instructions field? The default would stay the current prompt.
- Decision pending.

## 14. Later: personal coaches with conversation (not started)

- Create several coaches, each with a different method, and talk to them by text or voice.
- Examples: a coach inspired by a communicator the author follows, a storytelling coach, a tech-interview coach.
- Goal: real-time feedback while speaking, to improve communication.
- Likely stack: an LLM API, and possibly a voice API (ElevenLabs). Its own phase, after items 1 to 13.
- Decision pending: does a persona use the real person's name, or only the method?

## 15. Notetaker: define what it is (not started)

- The sidebar shows Notetaker as "Soon". It has no spec yet.
- Decide the scope before building: what it records or imports, and how it differs from Dictation.

## 16. Update the app from inside the app

- Today an update means running `npm run dist` and then opening the installer in `dist` by hand.
- Proposed: an "Update Dita" button in Settings that builds the installer from the source folder, runs it silently and restarts the app. Also an `npm run update` script for the terminal.

## 17. Analysis: suggest analogies and impact phrases (not started)

- In Analysis (the former weekly Coach), suggest analogies and impact phrases tied to the topics the author talks about in the dictations.
- Goal: richer speech, in the spirit of the Vinh Giang method (analogies, metaphors and similes).
- To decide: how often (each weekly review or on demand) and how many suggestions per topic.

## 18. Analysis: how the author runs projects and where to speed up (not started)

- A deeper review of how the author conducts projects, based on the content of the dictations (what they work on and how they think), not only the words used.
- Goal: point out where work can go faster: recurring blockers, rework, context switching, decisions left open.
- To decide: the period analysed, which dictations count (all, or only work-related), and privacy, since the content goes to Groq.

## 19. Settings: custom hold-to-talk and toggle shortcuts (not started)

- Today the hold-to-talk and on/off shortcuts are picked from a fixed list of presets.
- Proposed: let the user record their own combination, up to three keys (for example Ctrl + Shift + Space), for each of the two shortcuts.
- To decide: how to capture the keys (press-to-record field) and how to warn about combinations already used by Windows or other apps.

## 20. Settings: rename "Coach model" (not started)

- The "Coach model" label still uses the old name. Rename it to "Analysis model" / "Modelo das análises".

## 21. Appearance: smoother dark/light switch (not started)

- Switching between the dark and light theme is too abrupt. Add a short, subtle colour transition.

## 22. Sidebar: small flags for the interface language (not started)

- Replace the "PT" / "EN" text buttons at the bottom of the sidebar with small flag icons.

## 0. Bug (top priority, own session): Dita broken after startup

- Symptoms reported on the author's PC:
  - Wispr Flow opened together with Dita. Wispr Flow was quit, but Dita still does not work.
  - On launch, a JavaScript error notice appeared.
  - Middle mouse button and the other triggers start dictation but the overlay pill (the audio bar at the bottom) does not appear.
  - While dictating, the transcript showed random words taken from the dictionary (for example "Gravatá", "FullStack"). Later the audio seemed to work, but the pill still did not show.
- Possible causes to check first (hypotheses, not confirmed):
  - Dictionary words sent as a vocabulary hint, which can make the transcriber invent those words on short or silent audio.
  - Two apps listening to the same triggers (Wispr Flow and Dita) at startup.
  - The startup JavaScript error stopping the overlay or the trigger listener.
- Next step: open a new session, reproduce with the dev build, and read the startup error.

## Open decisions

- Item 2: global Esc or only while the pill is visible.
- Item 3: confirm before replacing, or block until the focus ends.
- Item 5: heading color.
- Item 8: final order of the feedback sections.
- Item 11: tag wording.
- Item 1: sidebar group names.
- Item 13: per-set evaluator prompt, yes or no.
- Item 14: persona uses a real name or only a method.
