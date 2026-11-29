@AGENTS.md

## Claude Code notes

- Before Java or Spring work, load the relevant `java-backend-skills:*` skills (for example `spring-web`,
  `spring-security`, `spring-testing`, `java-implement`, `java-design`, `java-build`, `java-performance`). They steer
  toward testing the real mechanism and reporting what was actually verified.
- Report verification honestly: say which commands ran and their result. Integration tests need Docker; if Docker is
  not running, say the PostgreSQL tests were not run instead of implying they passed.
- Put scratch files in the session scratchpad, not in the repository. `.claude/worktrees/` is git-excluded.
- Ask before pushing, opening a PR or merging; commit only when asked.
