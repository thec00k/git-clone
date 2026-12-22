# Changes made to the vendored skills

Everything else is a byte-for-byte copy of the source commit named in each `SOURCE.txt`.

- `threejs-aaa-graphics-builder/SKILL.md`: added a "Keepsake note" block after the frontmatter saying the paid generators, director and scaffold are not installed. Its body still mentions them; the note overrides that.
- `motion-camera`, `motion-depth`, `motion-3d-transforms`, `motion-rotation`, `motion-reflection` (from motion-design-agent `camera`, `depth`, `3d-transforms`, `rotation`, `reflection`): `name:` in the frontmatter renamed with a `motion-` prefix; the "Load from tokens/..." line now points to a `tokens.json` copied into each folder (from `tokens/camera|depth|rotation|reflection.tokens.json`; `motion-3d-transforms` uses `depth.tokens.json`, as the original does).
- All 15 pstack skills: removed `disable-model-invocation: true` from the frontmatter, so Claude can pick them up from a plain request instead of only a typed slash command.
- `how` (pstack): explores directly instead of spawning a subagent, and leads with plain English for non-coders.
- `blast-radius` (pstack): removed step 6, which ran the uninstalled multi-agent `arena` skill.
- `principle-explain-the-number` (pstack): removed the pointer to the uninstalled `benchmark-checklist` skill.
- `unslop` (pstack): description now says when to use it, so it does not load for every bit of writing.
