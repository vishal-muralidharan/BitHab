# Running the audit tasks with `/execute`

Each task in `tasks.json` has a handoff spec `.agents/handoff/TASK-NNN.md` and a row in `.agents/handoff/INDEX.md`. Specs, reports and INDEX are git-ignored by the handoff kit, so they exist only on the machine that ran `node docs/audit/make-specs.cjs generate`. Run that command on another machine to get the same specs (numbering is deterministic).

## How it works

1. `/execute` runs every row whose Status is `spec ready`, in table order, after `queue-check.sh` confirms that the branches exist, the base is the same and no two specs share a file.
2. After the executor sets a task to `in review`, run `/review-handoff`. It reviews, opens the pull request and merges with a merge commit, and sets the Status to `merged`.
3. Run `node docs/audit/make-specs.cjs release`. It finds the tasks whose dependencies are all `merged`, picks a batch whose files do not overlap, cuts their branches from the current `main` and sets them to `spec ready`. Then run `/execute` again.
4. Rows with `gated:` in the Target column are never released automatically. Clear the gate (see below), remove the `gated: ...` text from the Target column, and run `release`.

All other rows start as `blocked`. Here that means "waiting for a dependency or a gate", not that an executor failed.

## Gates

- **Owner input or approval:** the spec needs facts only the owner has (legal details, license, key restrictions, product decisions) or touches protected data (document structure, notes and logs storage).
- **Split first:** the audit says the work is bigger than one spec (effort L, more than 12 files, or one pull request per file). Cut it into specs of about 5 files or 8 steps with `/handoff`, then add rows for them.
- **Needs the Firebase emulator:** the check cannot run without `firebase-tools` and Java.

## Differences from a spec written by `/handoff`

- No failing test is committed first. The steps create the tests, and they are inside the allowlist. The reviewer must read them.
- Acceptance criteria that `check.sh` cannot express as an exit code (visual checks, owner confirmations, "shows at least") are listed in the spec's Context as reviewer checks.
- File allowlists come from the audit text. If a step needs another file, the executor stops and the spec needs a fix spec.

The numbering has a gap where an owner action sits (its number is skipped on purpose, so numbers stay stable).

## Also gated

- **A CSP can break the app:** verify the headers in a browser before running the spec.
- **Binary assets:** the owner supplies the files.

## Not a spec

- CI-004: Owner action: enable branch protection on main and require CI

## Index

| Spec | Audit task | Sev | Effort | Files | Manual checks | Release |
|---|---|---|---|---|---|---|
| TASK-001 | SEC-001 | P0 | M | 6 | 3 | gated: owner input or approval |
| TASK-002 | SEC-003 | P1 | S | 2 | 2 | gated: a CSP can break the app: verify in a browser first |
| TASK-003 | BUG-001 | P1 | M | 3 | 2 | auto |
| TASK-004 | PERF-001 | P1 | M | 2 | 1 | auto |
| TASK-005 | TEST-001 | P1 | M | 1 | 0 | auto |
| TASK-006 | DATA-001 | P1 | M | 2 | 2 | auto |
| TASK-007 | SEC-002 | P1 | M | 5 | 2 | auto |
| TASK-008 | DEP-001 | P1 | S | 2 | 1 | auto |
| TASK-009 | UX-002 | P1 | M | 3 | 0 | auto |
| TASK-010 | LEGAL-001 | P1 | S | 3 | 1 | gated: owner input or approval |
| TASK-011 | SEC-005 | P2 | M | 3 | 2 | auto |
| TASK-012 | SEC-006 | P2 | S | 4 | 1 | auto |
| TASK-013 | DATA-003 | P2 | S | 2 | 1 | auto |
| TASK-014 | DATA-004 | P2 | S | 4 | 1 | auto |
| TASK-015 | DATA-006 | P2 | M | 4 | 1 | auto |
| TASK-016 | BUG-002 | P2 | S | 2 | 1 | auto |
| TASK-017 | BUG-003 | P2 | S | 3 | 1 | auto |
| TASK-018 | BUG-004 | P2 | S | 2 | 1 | auto |
| TASK-019 | BUG-005 | P2 | M | 2 | 1 | auto |
| TASK-020 | ERR-001 | P2 | M | 5 | 0 | auto |
| TASK-021 | DATA-005 | P1 | M | 5 | 1 | auto |
| TASK-022 | ERR-002 | P2 | S | 5 | 1 | auto |
| TASK-023 | ERR-003 | P2 | S | 4 | 0 | auto |
| TASK-024 | UX-001 | P1 | S | 3 | 0 | auto |
| TASK-025 | ERR-004 | P2 | S | 4 | 1 | auto |
| TASK-026 | ERR-005 | P2 | S | 5 | 0 | auto |
| TASK-027 | ERR-006 | P2 | S | 2 | 0 | auto |
| TASK-028 | INC-001 | P2 | M | 4 | 1 | auto |
| TASK-029 | BUG-008 | P1 | M | 6 | 1 | auto |
| TASK-030 | INC-002 | P2 | S | 7 | 0 | auto |
| TASK-031 | INC-003 | P2 | S | 4 | 0 | auto |
| TASK-032 | INC-004 | P2 | S | 5 | 1 | auto |
| TASK-033 | LEGAL-002 | P1 | M | 2 | 0 | gated: owner input or approval |
| TASK-034 | INC-005 | P2 | M | 4 | 1 | auto |
| TASK-035 | INC-006 | P2 | S | 2 | 1 | auto |
| TASK-036 | INC-007 | P2 | S | 5 | 0 | auto |
| TASK-037 | INC-009 | P2 | M | 3 | 1 | auto |
| TASK-038 | ARCH-001 | P2 | S | 5 | 0 | auto |
| TASK-039 | DATA-002 | P1 | M | 9 | 0 | gated: split into several specs first |
| TASK-040 | ARCH-002 | P2 | M | 4 | 1 | auto |
| TASK-041 | ARCH-003 | P2 | M | 5 | 0 | auto |
| TASK-042 | ARCH-004 | P2 | M | 4 | 1 | auto |
| TASK-043 | ARCH-005 | P2 | M | 7 | 0 | auto |
| TASK-044 | BUG-007 | P2 | M | 4 | 1 | auto |
| TASK-045 | PERF-002 | P2 | L | 1 | 1 | gated: effort L: split first; split into several specs first |
| TASK-046 | PERF-003 | P2 | M | 3 | 1 | auto |
| TASK-047 | PERF-004 | P2 | M | 3 | 2 | gated: owner input or approval; binary assets: owner supplies them |
| TASK-048 | PERF-005 | P2 | M | 6 | 1 | auto |
| TASK-049 | TEST-003 | P2 | S | 3 | 1 | auto |
| TASK-050 | TEST-004 | P2 | M | 2 | 0 | auto |
| TASK-051 | CI-001 | P2 | S | 2 | 1 | auto |
| TASK-052 | CI-002 | P2 | S | 5 | 0 | auto |
| TASK-053 | CI-003 | P2 | S | 1 | 2 | auto |
| TASK-055 | CFG-001 | P2 | S | 3 | 1 | auto |
| TASK-056 | CFG-002 | P2 | S | 3 | 1 | gated: owner input or approval |
| TASK-057 | TEST-002 | P1 | L | 4 | 1 | gated: effort L: split first; needs the Firebase emulator |
| TASK-058 | SEC-004 | P2 | M | 2 | 3 | gated: needs the Firebase emulator |
| TASK-059 | OBS-001 | P2 | M | 4 | 0 | auto |
| TASK-060 | UX-003 | P2 | S | 6 | 0 | auto |
| TASK-061 | UX-004 | P2 | S | 3 | 0 | auto |
| TASK-062 | UX-005 | P2 | M | 8 | 0 | gated: split into several specs first |
| TASK-063 | UX-007 | P2 | S | 6 | 0 | auto |
| TASK-064 | UX-008 | P2 | S | 1 | 2 | auto |
| TASK-065 | UX-011 | P2 | M | 4 | 1 | gated: owner input or approval |
| TASK-066 | LEGAL-003 | P2 | S | 3 | 0 | auto |
| TASK-067 | LEGAL-004 | P2 | S | 2 | 0 | auto |
| TASK-068 | DOC-001 | P2 | S | 1 | 0 | auto |
| TASK-069 | DOC-002 | P2 | S | 1 | 1 | auto |
| TASK-070 | DB-001 | P2 | L | 5 | 1 | gated: owner input or approval; effort L: split first |
| TASK-071 | SEC-007 | P3 | S | 2 | 1 | auto |
| TASK-072 | BUG-006 | P3 | S | 2 | 1 | auto |
| TASK-073 | BUG-009 | P3 | S | 2 | 0 | auto |
| TASK-074 | BUG-010 | P3 | S | 3 | 0 | auto |
| TASK-075 | INC-008 | P3 | L | 3 | 1 | gated: effort L: split first; split into several specs first |
| TASK-076 | ARCH-006 | P3 | S | 8 | 0 | auto |
| TASK-077 | ARCH-007 | P3 | M | 4 | 1 | gated: split into several specs first |
| TASK-078 | PERF-006 | P3 | S | 7 | 0 | auto |
| TASK-079 | TEST-005 | P3 | S | 1 | 0 | auto |
| TASK-080 | DEP-002 | P3 | S | 2 | 1 | auto |
| TASK-081 | DEP-003 | P3 | S | 2 | 1 | auto |
| TASK-082 | UX-006 | P3 | S | 4 | 0 | auto |
| TASK-083 | UX-009 | P3 | S | 3 | 1 | auto |
| TASK-084 | UX-010 | P3 | S | 1 | 0 | auto |
| TASK-085 | DB-002 | P3 | M | 1 | 0 | gated: owner input or approval |
