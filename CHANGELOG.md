# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-31

### Added

- Repository bootstrap and GitHub standards
  (README, LICENSE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, Issue/PR templates, CI)
- Product specification v0.4 (docs/01–04)
- Tree block layout engine (TypeScript) with collision, axis wall, and shift tests
- React Flow layout demo (demo data, rank colors, descendant counts, minimap)
- PocketBase 0.40 schema, JS hooks for login/register/invite/tree
- React login, invite registration, real tree canvas, node drawer, invite panel
- Collapse: depth 30/+10, width 10/+1, ancestor 30/+10, localStorage
- Search API and search panel
- Deletion request state machine, soft delete, restore, recycle APIs, sweep cron
- Deletion banner and request-delete UI
- Admin console: full tree canvas, gear menu, members, recycle, deletion requests
- Member level display in profile drawer (relative to signed-in member)
- Rank management API and admin panel (create, rename, recolor, delete with replacement)
- Audit log API and admin panel
- Member profile editing for self and admins (nickname, gender, phone, wechat, city, join date, rank, note)
- Password change for members/admins and admin password reset with temporary password
- PWA: manifest, app icons, service worker precache, offline page and offline banner
- Avatar upload for members and admins, avatar display in drawers
- Deployment assets: systemd unit, Nginx config, backup script, deploy guide
- `partnerctl` CLI: counts, admin create/reset-password, reset with RESET-ALL confirmation
- Admin can reject pending/grace deletion requests
- All views can reset expansions with a refold button
- Tree API optimization for 10k nodes (single children map, in-memory ancestor walk, rank cache)

### Changed

- Node display: nickname in circle, rank color, rank name, descendant count; collapse shows `+` only
- Member display field renamed from `name` to `nickname` (migration included)
- Deletion recovery: restore whole subtree by `sponsor_id`
- License changed to Apache-2.0

## [0.0.0] - 2026-12-31

- Initial repository setup.
