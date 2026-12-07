---
name: "ChauCaoJudge Design System"
description: "A dark-first, high-precision desktop design system for school C++ programming labs, combining deep slate surfaces, muted indigo/cyan accents, and strict Vietnamese typographic hierarchy."
---

## Overview

ChauCaoJudge is a desktop-first C++ competitive programming and algorithm learning platform built for school computer labs (Electron and browser, LAN and Internet). Its interface balances two distinct operational modes: **Exam Focus** (high-contrast, distraction-free, deterministic feedback where students read problem statements, compile, test, and submit C++ solutions) and **Practice & Lab Management** (structured, scannable data tables, live proctoring grids, and 4-step contest wizards for teachers).

The visual style is **Technical Modernism**: deep slate surfaces that eliminate glare in dimly lit computer labs, paired with muted indigo primary actions and cyan secondary telemetry indicators. In light mode, crisp cool-tinted paper surfaces preserve legibility under bright classroom lighting. Every verdict, connection state, and score pairs color with an icon, text label, and tabular monospace metrics so nothing relies on color alone.

## Colors

The palette is anchored in deep slate neutrals (`#0B1326` dark ground, `#FAF8FF` light ground) with indigo (`#4F46E5` / `#C3C0FF`) for primary actions and cyan (`#006780` / `#6CD3F7`) for secondary telemetry, live indicators, and IDE accents.

- **Primary (Indigo):** Reserves visual weight for primary CTAs (`Nộp bài`, `Tạo kỳ thi`, `Kết nối`), active navigation indicators, and focus rings.
- **Secondary (Cyan):** Highlights live LAN/telemetry status, active timers, and code-execution controls (`Chạy thử`, `Biên dịch`).
- **Semantic Verdicts (Success / Warning / Error):** Strictly reserved for judge verdicts (`AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`), connection health (`LAN Online`, `Mất kết nối`), and proctoring alerts. Never used decoratively.

```yaml
colors:
  light:
    primary: "#3525CD"
    on-primary: "#FFFFFF"
    primary-container: "#4F46E5"
    on-primary-container: "#FFFFFF"
    secondary: "#006780"
    on-secondary: "#FFFFFF"
    secondary-container: "#DDF4FF"
    on-secondary-container: "#003543"
    tertiary: "#7E3000"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFDBCC"
    on-tertiary-container: "#351000"
    success: "#15803D"
    on-success: "#FFFFFF"
    success-container: "#DCFCE7"
    on-success-container: "#14532D"
    warning: "#B45309"
    on-warning: "#FFFFFF"
    warning-container: "#FEF3C7"
    on-warning-container: "#78350F"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#131B2E"
    surface: "#FAF8FF"
    surface-dim: "#D2D9F4"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FF"
    surface-container: "#EAEDFF"
    surface-container-high: "#E2E7FF"
    surface-container-highest: "#DAE2FD"
    on-surface: "#131B2E"
    surface-variant: "#E3E0F4"
    on-surface-variant: "#464555"
    outline: "#777587"
    outline-variant: "#C7C4D8"
    inverse-surface: "#283044"
    inverse-on-surface: "#EEF0FF"
    inverse-primary: "#C3C0FF"
  dark:
    primary: "#C3C0FF"
    on-primary: "#1D00A5"
    primary-container: "#4F46E5"
    on-primary-container: "#FFFFFF"
    secondary: "#6CD3F7"
    on-secondary: "#003543"
    secondary-container: "#004E61"
    on-secondary-container: "#B7EAFF"
    tertiary: "#FFB695"
    on-tertiary: "#571F00"
    tertiary-container: "#7B2F00"
    on-tertiary-container: "#FFDBCC"
    success: "#4ADE80"
    on-success: "#052E16"
    success-container: "#14532D"
    on-success-container: "#BBF7D0"
    warning: "#FBBF24"
    on-warning: "#451A03"
    warning-container: "#78350F"
    on-warning-container: "#FEF3C7"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0B1326"
    on-background: "#DAE2FD"
    surface: "#0B1326"
    surface-dim: "#060E20"
    surface-bright: "#31394D"
    surface-container-lowest: "#060E20"
    surface-container-low: "#131B2E"
    surface-container: "#171F33"
    surface-container-high: "#222A3D"
    surface-container-highest: "#2D3449"
    on-surface: "#DAE2FD"
    surface-variant: "#464555"
    on-surface-variant: "#C7C4D8"
    outline: "#918FA1"
    outline-variant: "#464555"
    inverse-surface: "#DAE2FD"
    inverse-on-surface: "#283044"
    inverse-primary: "#4D44E3"
```

## Typography

ChauCaoJudge uses a three-role typographic system with full Vietnamese diacritic legibility: **Red Hat Text** for structural headlines and section titles, **Instrument Sans** for dense UI controls, tables, and problem statements, and **Source Code Pro** for C++ source code, `stdin`/`stdout` console output, contest timers, ping (`ms`), and memory (`MB`) telemetry. All numeric metrics, timers, and table scores use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Text"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Red Hat Text"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Red Hat Text"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Source Code Pro"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a **Desktop-First App Shell** (`1440×900` primary canvas, `1280×720` compact lab viewport) built on a strict `4px` base unit and `8px` primary rhythm:
- **App Shell:** Fixed-width left sidebar (`240px` expanded, `64px` collapsed rail on narrow viewports `<= 1280px` or in IDE focus mode), `48px` sticky top utility bar (breadcrumb, LAN/Internet status chip, ping, theme switcher, command palette trigger `Ctrl+K`, account menu), and `28px` bottom connection status bar.
- **IDE Split Layout:** Resizable 2-pane or 3-pane split (`Problem Statement` | `Monaco Editor + File Tree` | `Bottom Console/Verdict Dock`) with `1px` hairline dividers (`outline-variant`) rather than heavy card borders.
- **Data Tables & Monitoring Grids:** Comfortable density for management lists (`48px` row height) and compact density for Live Monitor matrices (`36px` row height) with horizontal scroll inside the table container and sticky first identifier column.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  section: 48px
```

## Elevation & Depth

ChauCaoJudge relies on **Tonal Surface Layering** and **Crisp 1px Hairline Outlines** (`outline-variant`) rather than heavy drop shadows.
- **Level 0 (`surface` / `surface-dim`):** App background and IDE code canvas (`#0B1326` / `#060E20`).
- **Level 1 (`surface-container-low`):** Sidebar rail, secondary panels, and problem statement pane.
- **Level 2 (`surface-container`):** Primary cards, contest rows, data tables, and console dock.
- **Level 3 (`surface-container-high` / `surface-container-highest`):** Hover states, active tabs, dropdown menus, and modal dialogs.
- **Exam Focus Rule:** Disable all ambient blurs, 3D VFX, and decorative glows inside active exam rooms and Live Monitor views.

## Shapes

Controlled, technical radii that feel crisp and IDE-native without looking boxy or overly playful.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is immediate and functional, respecting `prefers-reduced-motion` and the global **Giảm chuyển động (Reduced Motion)** toggle. Inside exam rooms, transitions are strictly limited to instant state feedback (`100ms`).

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language:** Natural, accented Vietnamese (`tiếng Việt có dấu`). Retain standard competitive programming and system terms where expected: `C++`, `Monaco`, `PIN`, `LAN`, `STDOUT`, `STDERR`, `AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`, `Rating`, `Pretest`, `Live Monitor`.
- **Tone:** Direct, calm, and unambiguous. In exam contexts, never use celebratory fluff or vague warnings; state exact scope, target, and consequence (e.g., `"Bạn sắp kết thúc phiên thi sớm. Các bài đã nộp vẫn được giữ điểm, nhưng bạn sẽ không thể nộp thêm."`).
- **Action Labels:** Use clear verb phrases (`Chạy thử`, `Kiểm tra biên dịch`, `Nộp bài`, `Kết thúc phiên`, `Tạo kỳ thi`, `Mở khóa thí sinh`).
- **Error & Disconnection States:** Always distinguish between **no Internet** vs. **LAN server unreachable**, **local saved draft** vs. **server-accepted submission**, and **stale cached data** vs. **live telemetry**.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
