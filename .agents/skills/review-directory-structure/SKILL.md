---
name: review-directory-structure
description: Use this skill to place new files or move files in bithab. Describes each source layer and the root cleanliness rule.
---
<!-- build-forge:generated v1 body=1f26843c6413b68685fd3b945aba5942895c4cd0dfb50d5cbc96f995a1ed9fca -->

<!-- Generated from .agents/project-profile.yaml by project-bootstrap. Edit the profile, then re-render. -->

# Directory structure of bithab

| Path | Purpose |
|---|---|
| `src/pages` | Page components for routes |
| `src/components/layout` | Shared UI layout components |
| `src/components/common` | Shared common UI components |
| `src/context` | Global state contexts |
| `src/api` | Data and sign-in adapters and API client functions |
| `src/config` | Client Supabase initialization |
| `src/assets` | Static media and icons |
| `src/assets/css` | Component and global stylesheets |

Tests: live in a tests folder.

## Root

Allowed in the repo root: `index.html`, `vite.config.js`, `vercel.json`, `.oxlintrc.json`. Put nothing else there.

## Before you add a file

Search first with `repo-search`. Reuse or extend an existing file when it fits.
<!-- BEGIN CUSTOM: notes -->
<!-- END CUSTOM: notes -->
