# Quality bar (what judges dock; read before writing the spec and before saying "done")

- Floor (any miss caps the score): text contrast >= 4.5:1, visible keyboard focus, works at 390px with
  nothing sticking out (sideways-scrolling strips need a visible cue: edge fade or a peeking item), every control does something, no placeholder text.
- States: every screen has empty, loading, error AND success states. A finished action (save, export,
  send) shows visible confirmation, not only a screen-reader announcement.
- Robustness: validate input, friendly errors, no crash on bad input, and user data survives a
  reload (persist it, e.g. localStorage/IndexedDB) unless the spec says why not.
- Identity: define a small token set (type, color, radius, one signature detail) that fits the
  product; stock framework defaults (e.g. Tailwind zinc + indigo cards) read as a template.
- Code: real domain model with pure, tested logic; no side effects inside state updaters; no dead
  code or unused dependencies.
- Docs: README runs in under 5 minutes; `make verify-clean` passes on a fresh clone.
