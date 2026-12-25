---
name: gym-ui-design
description: Apply Gym Tracker's visual design system whenever creating or modifying this project's React frontend, including its pages, components, layouts, and CSS.
---

# Gym Tracker UI design

Use a premium, modern fitness aesthetic with a dark theme by default. Apply these requirements to the frontend surfaces you create or modify.

## Design tokens

| Role | Value |
| --- | --- |
| Page background | `#0A0A0A` |
| Cards and raised surfaces | `#171717` |
| Primary accent | `#CCFF00` |
| Primary text | `#FFFFFF` |
| Secondary text | Muted grey with readable contrast |
| Typeface | Inter with a system sans-serif fallback |
| Corner radius | `16px` for cards and controls |
| Spacing | An `8px` grid for layout gaps, padding, and margins |

Define or reuse shared CSS custom properties in `styles.css`. Reserve the lime accent for primary actions, selection, and focus. Use dark text on lime-filled controls for legibility. Keep headings, labels, and workout values distinct through type size and weight.

## Components and layout

- Reuse shared React components and styles for cards, buttons, fields, navigation, and other repeated patterns. Keep hover, focus, disabled, and error states consistent.
- Start with the phone layout. Keep workout entry and navigation comfortable to tap, and let layouts adapt to wider screens. Check long exercise names and narrow viewports for overflow.
- Use a consistent minimalist icon style. Give icon-only controls accessible names.
- Use short, subtle transitions for feedback and respect `prefers-reduced-motion`.
- Favor solid surfaces, clear hierarchy, and space. Avoid unnecessary gradients, decoration, and filler copy.

Review the changed surfaces at mobile and desktop widths and check that keyboard focus and essential text remain legible in the dark theme.
