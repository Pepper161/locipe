# Figma Screen Mapping Memo

Date: 2026-03-10

## Purpose
Map the provided Figma screens to the current repository implementation without treating the mockups as implementation truth.

Source of truth used for this memo:
- current routes under `app/[locale]`
- current shared components under `components/`
- current localization structure under `messages/`
- current API handlers under `app/api/`
- current Prisma schema in `prisma/schema.prisma`

## Screen-to-Route Mapping

### 1. `home-default`
- Figma intent: splash / branded default entry screen
- Current mapping: no real route
- Closest implementation: pre-entry concept only, before `app/[locale]/page.tsx`
- Notes:
  - the current app already opens directly into the image upload / scan flow
  - introducing this screen would change the current navigation model

### 2. `onboarding`
- Figma intent: onboarding carousel / intro step
- Current mapping: no route
- Closest implementation: none
- Notes:
  - no onboarding state
  - no persistence for completion / skip
  - no current route transition logic for onboarding

### 3. `signin`
- Figma intent: sign-in / guest choice screen
- Current mapping: no existing sign-in route or auth flow
- Closest implementation:
  - `components/ui/button.tsx`
  - `components/language-switcher.tsx`
  - locale-driven copy in `messages/*.json`
- Notes:
  - safe only as a visual screen with guest-first behavior
  - real Google / email auth is not implemented

### 4. `app-home`
- Figma intent: authenticated app home with discovery feed and bottom navigation
- Current mapping: partial only
- Closest implementation:
  - `app/[locale]/page.tsx`
  - `app/[locale]/recipes/page.tsx`
  - recipe-related APIs under `app/api/recipes/*`
- Notes:
  - the Figma IA assumes a dish-discovery home
  - the current app centers on ingredient scan -> recipe results

### 5. `app-explore`
- Figma intent: dish discovery / search / category browsing
- Current mapping: partial only
- Closest implementation:
  - recipe search and list flows
  - `app/[locale]/recipes/page.tsx`
  - `app/api/recipes/search/route.ts`
- Notes:
  - discovery page is possible, but the full mockup assumes unsupported recent-search and bookmark behavior

### 6. `app-saved`
- Figma intent: saved dishes / saved recipes
- Current mapping: none
- Closest implementation: none
- Notes:
  - no favorites model
  - no saved route
  - no saved API contract

### 7. `app-profile`
- Figma intent: user profile / preferences / activity / sign-out
- Current mapping: none
- Closest implementation: none
- Notes:
  - no auth
  - no user profile model
  - no preference persistence

### 8. `scan`
- Figma intent: camera-led scan screen
- Current mapping: strong match
- Closest implementation:
  - `app/[locale]/page.tsx`
  - `components/image-upload.tsx`
  - `components/upload-progress.tsx`
- Notes:
  - the current app already supports camera and gallery upload
  - this is one of the safest Figma-driven redesign targets

### 9. `scan-result`
- Figma intent: scan result / detected dish summary
- Current mapping: strongest match is results flow
- Closest implementation:
  - `app/[locale]/(recipes)/results/page.tsx`
  - `components/results-recipes-client.tsx`
- Notes:
  - current app is ingredient-to-recipes, not dish-identification-first
  - visual treatment can be adapted, but semantics must follow current API output

### 10. `recipe`
- Figma intent: customizable recipe settings screen
- Current mapping: recipe detail only
- Closest implementation:
  - `app/[locale]/recipes/[id]/page.tsx`
- Notes:
  - current logic supports servings scaling
  - current logic does not support spice preference customization, dietary filtering, or budget-mode recipe regeneration in this UI shape

## Risk Assessment Per Screen

### Low risk
- `scan`

### Low-medium risk
- `scan-result`

### Medium risk
- `signin` only if treated as a guest-first visual screen without introducing unsupported auth behavior

### Medium-high risk
- `app-explore`
- `recipe`

### High risk
- `home-default`
- `onboarding`
- `app-home`

### Very high risk
- `app-saved`
- `app-profile`

## Reusable Component Inventory

Existing components and patterns that should be reused before adding new abstractions:

- `components/ui/button.tsx`
- `components/ui/card.tsx`
- `components/ui/badge.tsx`
- `components/language-switcher.tsx`
- `components/image-upload.tsx`
- `components/upload-progress.tsx`
- `components/results-recipes-client.tsx`
- `components/ingredient-detail-dialog.tsx`
- `components/nearby-stores-map.tsx`

Shared implementation constraints to preserve:

- locale routing under `app/[locale]`
- copy in `messages/ja.json` and `messages/en.json`
- existing recipe and ingredient contracts in `lib/types.ts`
- current schema in `prisma/schema.prisma`

## Safest Implementation Order

1. `scan`
2. `scan-result`
3. `recipe` as visual refinement around existing recipe-detail behavior only
4. `signin` as guest-first, no-auth screen
5. `app-explore` as a tightly scoped read-only discovery page
6. `app-home` only after reconciling it with the real IA
7. `home-default`
8. `onboarding`
9. `app-saved`
10. `app-profile`

## Screens To Skip or Defer

### Defer
- `home-default`
  - defer unless a branded splash / landing route is explicitly wanted
- `onboarding`
  - defer until onboarding state and skip / completion logic exist
- `app-home`
  - defer until the product IA is intentionally changed
- `app-saved`
  - defer until favorites persistence exists
- `app-profile`
  - defer until auth, session, and user preference storage exist

### Partial-only adaptation
- `scan-result`
  - adapt visuals only
  - preserve ingredient / recipe result semantics from the current APIs
- `recipe`
  - adapt layout only around what the current detail page actually supports
  - servings is supported
  - advanced customization controls should stay deferred

## Sign-In Implementation Note

The sign-in screen was the only Figma target that could be safely implemented in limited form without backend changes.

Safe elements:
- gradient hero
- logo tile
- benefit checklist
- guest CTA
- visual hierarchy

Required adaptation:
- Google sign-in must not be presented as working
- email sign-in must not be presented as working
- Terms / Privacy links should not imply missing routes if they do not exist
- guest mode must remain the actual usable path
