# Design Tokens Blueprint

Extracted CSS custom properties, role mappings, and theme palettes.

## Token roles and theme values

| Token | Role | Light Value | Dark Value | Evidence |
|---|---|---|---|---|
| `--accent-color` | action | `#58A6FF` | `unknown` | `src/assets/css/style.css:8` |
| `--accent-hover` | action | `var(--accent-secondary)` | `unknown` | `src/assets/css/style.css:28` |
| `--accent-primary` | action | `var(--accent-color)` | `unknown` | `src/assets/css/style.css:26` |
| `--accent-primary-rgb` | action | `88, 166, 255` | `unknown` | `src/assets/css/style.css:9` |
| `--accent-secondary` | action | `var(--secondary-color)` | `unknown` | `src/assets/css/style.css:27` |
| `--primary-color` | action | `#58A6FF` | `unknown` | `src/assets/css/style.css:4` |
| `--primary-color-rgb` | action | `var(--accent-primary-rgb)` | `unknown` | `src/assets/css/style.css:10` |
| `--primary-hover` | action | `var(--accent-secondary)` | `unknown` | `src/assets/css/style.css:29` |
| `--secondary-color` | action | `#1F6FEB` | `unknown` | `src/assets/css/style.css:5` |
| `--border-color` | border | `#2D3845` | `unknown` | `src/assets/css/style.css:15` |
| `--fa-border` | border | `var(--border-color)` | `unknown` | `src/admin/admin.css:7` |
| `--focus-card-border` | border | `rgba(255, 255, 255, 0.45)` | `unknown` | `src/assets/css/focus.css:17` |
| `--fa-font` | font | `'Geist', sans-serif` | `unknown` | `src/admin/admin.css:10` |
| `--transition` | motion | `0.3s cubic-bezier(.4,0,.2,1)` | `unknown` | `src/assets/css/style.css:35` |
| `--bottom-nav-height` | other | `4.75rem` | `unknown` | `src/assets/css/style.css:1268` |
| `--danger-color` | other | `var(--error-color)` | `unknown` | `src/assets/css/style.css:33` |
| `--dashboard-calendar-base` | other | `calc(var(--dashboard-card-collapsed) * 2 - 44px)` | `unknown` | `src/assets/css/dashboard.css:485` |
| `--dashboard-card-collapsed` | other | `clamp(200px, 42vh, 260px)` | `unknown` | `src/assets/css/dashboard.css:481` |
| `--dashboard-card-expanded` | other | `clamp(380px, 62vh, 500px)` | `unknown` | `src/assets/css/dashboard.css:482` |
| `--dashboard-list-collapsed` | other | `clamp(160px, 36vh, 220px)` | `unknown` | `src/assets/css/dashboard.css:483` |
| `--dashboard-list-expanded` | other | `clamp(360px, 62vh, 480px)` | `unknown` | `src/assets/css/dashboard.css:484` |
| `--error-color` | other | `#F85149` | `unknown` | `src/assets/css/style.css:20` |
| `--fa-danger` | other | `var(--error-color)` | `unknown` | `src/admin/admin.css:8` |
| `--fa-muted` | other | `var(--text-muted)` | `unknown` | `src/admin/admin.css:6` |
| `--shadow` | other | `0 4px 6px rgba(0, 0, 0, 0.3)` | `unknown` | `src/assets/css/style.css:21` |
| `--success-color` | other | `#3FB950` | `unknown` | `src/assets/css/style.css:18` |
| `--warning-color` | other | `#D29922` | `unknown` | `src/assets/css/style.css:19` |
| `--fa-radius` | radius | `var(--radius)` | `unknown` | `src/admin/admin.css:9` |
| `--radius` | radius | `12px` | `unknown` | `src/assets/css/style.css:34` |
| `--background-color` | surface | `#0A0E14` | `unknown` | `src/assets/css/style.css:6` |
| `--bg-hover` | surface | `rgba(255, 255, 255, 0.05)` | `unknown` | `src/assets/css/style.css:32` |
| `--bg-primary` | surface | `var(--background-color)` | `unknown` | `src/assets/css/style.css:24` |
| `--bg-secondary` | surface | `var(--surface-color)` | `unknown` | `src/assets/css/style.css:25` |
| `--bg-tertiary` | surface | `color-mix(in srgb, var(--text-primary) 8%, var(--bg-secondary))` | `unknown` | `src/assets/css/style.css:30` |
| `--fa-bg` | surface | `var(--background-color)` | `unknown` | `src/admin/admin.css:3` |
| `--fa-surface` | surface | `var(--surface-color)` | `unknown` | `src/admin/admin.css:4` |
| `--focus-card-bg` | surface | `rgba(255, 255, 255, 0.25)` | `unknown` | `src/assets/css/focus.css:16` |
| `--header-bg` | surface | `var(--surface-color)` | `unknown` | `src/assets/css/style.css:31` |
| `--surface-color` | surface | `#131920` | `unknown` | `src/assets/css/style.css:7` |
| `--fa-text` | text | `var(--text-primary)` | `unknown` | `src/admin/admin.css:5` |
| `--focus-text` | text | `#000000` | `unknown` | `src/assets/css/focus.css:15` |
| `--text-muted` | text | `var(--text-secondary)` | `unknown` | `src/assets/css/style.css:13` |
| `--text-primary` | text | `#B8D4F1` | `unknown` | `src/assets/css/style.css:11` |
| `--text-secondary` | text | `#7A99B8` | `unknown` | `src/assets/css/style.css:12` |
| `--text-tertiary` | text | `var(--text-secondary)` | `unknown` | `src/assets/css/style.css:14` |

## Typography tokens

- `--fa-font`: `'Geist', sans-serif` (`src/admin/admin.css:10`)

## Motion tokens

- `--transition`: `0.3s cubic-bezier(.4,0,.2,1)` (`src/assets/css/style.css:35`)

<!-- BEGIN CUSTOM: contracts -->
<!-- END CUSTOM: contracts -->
