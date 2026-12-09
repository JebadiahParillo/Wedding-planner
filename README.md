# Wedding Planner

A phone app for laying out wedding seating: drag tables around a floor plan,
add guests by name, and place people at tables.

## Status

Phase 0 (bootstrap) of ai-workflow's
[new-application track](https://github.com/JebadiahParillo/ai-workflow/blob/main/skills/start/tracks/new-app.md).
No code yet. The idea gets written up as `docs/brief.md` in phase 1
(`/new-app`), then shaped, given an architecture, and built as an MVP.

## Working in this repo

The workflow skills are committed in `.claude/skills/` (see
[`VENDORED.md`](.claude/skills/VENDORED.md)), so any Claude session or
project thread in this repo has `/start`, `/new-app`, `/shape` and the rest.
To update them, re-run ai-workflow's `skills/setup-repo/scripts/vendor-skills`
and commit.

Full `/setup-repo` (CLAUDE.md, `scripts/check`, CI) waits for phase 4, when
there is code to check.
