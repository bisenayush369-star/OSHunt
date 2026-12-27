---
version: "alpha"
name: "OSHunt"
description: "Dark, quiet developer UI: near-black surfaces, hairline borders, 6px corners, one accent per page."
colors:
  background: "#090909"
  surface-1: "#0f0f10"
  surface-2: "#151516"
  surface-3: "#1d1d20"
  line: "#1d1d1f"
  line-strong: "#2a2a2d"
  text: "#ededed"
  text-body: "#c8c8cc"
  text-muted: "#a1a1a8"
  accent: "#a8ff3e"
  accent-discovery: "#79c0ff"
  accent-trending: "#e3b341"
  success: "#3fb950"
  warning: "#e3b341"
  danger: "#f85149"
typography:
  display:
    fontFamily: JetBrains Mono
    fontWeight: 700
    letterSpacing: -0.03em
    lineHeight: 1.12
  reading:
    fontFamily: Inter
    fontWeight: 400
    lineHeight: 1.65
rounded:
  control: 4px
  card: 6px
spacing:
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.background}"
    rounded: "{rounded.card}"
  card:
    backgroundColor: "{colors.surface-1}"
    borderColor: "{colors.line-strong}"
    rounded: "{rounded.card}"
---

## Overview

A tool for developers, not a marketing site. It should feel like it belongs next to an editor and GitHub: dense where there is data, calm everywhere else. Every page is part of one product, but Discovery, Trending, Hunt and GitLense stay easy to tell apart.

The source of truth for shared tokens is `components/site/site.css` (`--os-*`).

## Colors

- **Background and surfaces** step up gently: `#090909`, `#0f0f10`, `#151516`, `#1d1d20`.
- **Text:** `#ededed` for headings, `#c8c8cc` for body, `#a1a1a8` for secondary.
- **Accent:** lime `#a8ff3e` is the brand colour.
- **Page accents:** Discovery is sky blue `#79c0ff`. Trending is amber `#e3b341`, with no green.
- **Hunt and GitLense** keep their own established colours.
- Text must reach 4.5:1 on its background. Grey `#737373` is too faint for small text.

## Typography

Two styles, on purpose.

1. **Display (`.os-display`):** JetBrains Mono, bold, tight. Headings, numbers, code and terminal windows, where something should stand out.
2. **Reading (`.os-sans`):** Inter. Longer text that people read.

Inputs are at least 16px on phones so iOS does not zoom.

## Layout

- Navbar: Hunt, GitLense, Trending, Discovery. No bottom tab bar.
- One centred column with generous top space. Filters open from the left.
- Cards in one column on phones, two from 768px. Columns must be able to shrink (`grid-cols-1`, `min-w-0`).
- No sideways page scroll at 320px. Only code blocks and comparison tables scroll sideways.

## Elevation & Depth

Depth comes from surface steps and 1px lines, not shadows. Shadows are only for things that float: menus, sheets, toasts.

## Shapes

6px on cards, buttons and inputs. 4px on small controls. No pills and no fully round buttons.

## Components

- **Buttons:** one solid accent button per view. Others are outlined or plain. Every button has a pressed state.
- **Cards:** name, one-line description, the few facts that help decide, and actions.
- **Chips:** show what was understood from a search, each removable.
- **Panels:** details open in a side sheet; on phones the close and arrow buttons sit above the title.
- **Toasts:** confirm saving and removing.
- **Footer:** two-tone OSHunt wordmark, three link columns, and "Built with ♥ by Ayush for open source contributors".
- **Legal pages:** plain text with a heading list. No decoration.

Motion is short (100 to 200ms) with `cubic-bezier(.23,1,.32,1)`, and is turned off for people who ask for reduced motion.

## Do's and Don'ts

**Do**
- Use `--os-*` tokens instead of new colours.
- Label example data as an example.
- Let long names wrap, and keep the repository name visible before the owner.

**Don't**
- Show invented numbers, reviews or testimonials.
- Link to a page that does not exist.
- Add a new colour, shape or font for one screen.
- Use `text-neutral-500` or darker for small text.
