---
name: Padrões de UI
description: Biblioteca de padrões de interface comprovados para formulários, tabelas, modais, notificações e navegação em aplicações web.
---

# UI Patterns

> UI patterns exist because they work. Users already know how to use them.

## Scope
Use this skill when implementing common UI patterns, selecting the right pattern for a use case, ensuring consistency, or auditing an interface for pattern misuse.

## Principle
Use established patterns for standard interactions. Innovate only when standard patterns fail your users.

## Core Patterns Library

### Form Patterns
- **Inline validation**: Validate on blur, show errors immediately
- **Multi-step form**: Progress indicator, back button, preserve data
- **Search with autocomplete**: Debounce 300ms, keyboard navigable results
- **Date picker**: Calendar + text input, clear button, ARIA labels

### Navigation Patterns
- **Sticky header**: Max 64px height, shadow on scroll
- **Breadcrumbs**: For 3+ level hierarchy
- **Tabs**: 2-7 items, same-page content switching
- **Pagination vs infinite scroll**: Pagination for data tables; infinite scroll for feeds

### Feedback Patterns
- **Toast notifications**: Top-right, auto-dismiss 5s, persistent for errors
- **Skeleton loading**: Exact shape of content that will load
- **Empty states**: Illustration + message + CTA (never blank)
- **Error pages**: 404 (helpful navigation), 500 (status + retry)

### Data Display Patterns
- **Data table**: Sortable columns, pagination, row actions, bulk select
- **Card grid**: Consistent card heights, clear hierarchy, hover state
- **Timeline**: Chronological events, clear date markers
- **Stats/KPI tiles**: Large number, label, trend indicator

### Modal & Overlay Patterns
- **Dialog/Modal**: Focus trap, Escape to close, overlay click to close, max 600px
- **Drawer/Sidebar**: Slide from right, backdrop, close button
- **Tooltip**: Hover/focus triggered, 2-3 seconds delay, never covers content
- **Popover**: Click triggered, dismissable, positioned smart

### Status Patterns
- **Loading states**: Skeleton > Spinner > Progress bar (in order of preference)
- **Success states**: Green checkmark + message + next action
- **Error states**: Red + specific error + recovery action
- **Empty states**: Descriptive + action to populate

## Checklist
- [ ] Every form has inline validation
- [ ] Loading states for all async operations
- [ ] Empty states for all data-driven components
- [ ] All modals have focus trap + Escape close
- [ ] Toast notifications auto-dismiss after 5s (errors persist)
- [ ] Tables have sortable columns and pagination
