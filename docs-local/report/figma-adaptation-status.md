# Locipe Figma Adaptation Status

Date: 2026-03-10

## Supported Screens
- `app/[locale]/page.tsx`
  - scan-first home / entry
- `app/[locale]/(recipes)/results/page.tsx`
  - ingredient-to-recipes results
- `app/[locale]/recipes/[id]/page.tsx`
  - recipe detail
- `app/[locale]/recipes/page.tsx`
  - read-only explore / ingredient search
- `app/[locale]/signin/page.tsx`
  - guest-first placeholder only

## Deferred Screens
- onboarding
- splash / home-default
- saved
- profile

## Current MVP Flow
1. upload or capture one ingredient image on home
2. identify the ingredient through the current API flow
3. open recipe results based on the ingredient match
4. open a recipe detail page
5. optionally browse the read-only explore page

## Known Risks
- `signin` exists visually, but real auth is not implemented
- `results` is still ingredient-driven, not a true dish-classification product
- `explore` is read-only and should not imply bookmarks, recent history, or advanced filtering
- `results-recipes-client` still has the highest UI complexity and is the most fragile interactive screen

## No-Go Areas
- real authentication or session handling
- favorites, bookmarks, saved recipes, or saved dishes
- onboarding state, cookies, localStorage-based first-run flow
- bottom-nav app architecture conversion
- schema or API expansion just to match Figma

## Recommended Next Implementation Order
1. stabilize `scan` and `home` hierarchy
2. tighten `scan-result` copy and layout consistency
3. align `recipe detail` styling with the main shell
4. refine `explore` as a read-only catalog
5. keep `signin` low-priority and honest
6. clean up low-risk warnings and shared visual inconsistencies
