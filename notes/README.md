# notes/ — Per-Task Write-Ups & Lessons

Write one small Markdown file per substantive task, bug fix, or investigation instead of growing a single giant log file:

```
notes/<YYYY-MM>/<YYYY-MM-DD>-<card>-<short-slug>.md
```

Example template:

```markdown
# Plain-language title of what happened

*YYYY-MM-DD · #001 · <Agent> · <Exact Model>*

What changed, why, what was measured or verified, and what failed before the fix.

## The lesson

One reusable takeaway future sessions can find via `node tools/query.cjs lessons <word>`.
```
