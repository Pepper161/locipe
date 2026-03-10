# Repository Guidelines

## Source of Truth
When making changes, treat the current codebase, Prisma schema, existing API contracts, and current route structure as the source of truth. Old prototype assumptions, temporary mock behavior, and exploratory design artifacts are secondary references only. If a design proposal conflicts with the current implementation, prefer adapting the UI/UX to the real data model and route structure unless the task explicitly includes backend or schema refactoring.

## Project Structure & Module Organization
This project is a Next.js App Router application.

- `app/` contains route segments, pages, layouts, and API handlers.
- `app/[locale]/` contains localized route segments and user-facing pages.
- `app/api/` contains server endpoints for AI-related flows, ingredient lookup, recipe flows, and related backend logic.
- `components/ui/` contains reusable low-level UI primitives.
- `components/` contains feature-level and composite UI components.
- `lib/` contains shared utilities, helpers, types, server logic, and Prisma client setup.
- `prisma/` contains the schema, migrations, and seed data.
- `public/` contains static assets such as images and icons.
- `messages/` contains localization message files.
- `docs/` contains product notes, UX notes, and implementation-related documentation.

Keep new code close to the feature it belongs to unless it is clearly reusable across routes or features.

## Product Direction
Locipe is a mobile-first food discovery and recipe support product centered around local dishes. Depending on the current repository state, the app may include flows such as:
- dish discovery,
- search,
- image-based dish or ingredient recognition,
- AI-assisted recipe generation or adaptation,
- saved items / favorites,
- profile or preference-related screens.

Do not assume every conceptual feature is fully implemented. When editing or extending flows, match the current product scope already present in the repository.

## Implementation Principles
- Prefer incremental changes over broad rewrites.
- Preserve existing route structure, API shapes, and database contracts unless the task explicitly requires changing them.
- Do not hardcode prototype-era assumptions such as fixed card counts, fixed servings options, fixed result layouts, or specific visual inspiration unless the current implementation already depends on them.
- If behavior is uncertain, inspect the relevant page, API handler, Prisma schema, and shared types before changing the UI.
- Keep the mobile experience as the primary target.
- Favor realistic MVP improvements over speculative future-platform features.

## Data & AI Guidelines
- Respect the current Prisma schema and seeded data model.
- Do not invent new fields in the UI without also confirming that they exist in the database, API response, or server-side mapping.
- For AI-related features, make uncertainty visible in the UI where relevant. Do not present AI outputs as guaranteed facts.
- If image recognition, dish matching, or recipe generation already has an existing request/response shape, preserve it unless the task explicitly includes backend changes.
- When working with food names, synonyms, aliases, or multilingual labels, reuse the existing normalization logic and seed conventions instead of introducing one-off string handling in the UI.

## Figma / Design-Driven Changes
- Treat Figma mockups as directional references, not implementation truth.
- Before implementing a Figma-based change, inspect the existing route, component tree, data requirements, API handlers, and Prisma schema.
- Preserve current route structure, loading states, empty states, and error states unless the task explicitly includes product or backend changes.
- If a Figma design conflicts with the current implementation, adapt the design to the codebase instead of forcing the code to match the mockup.
- Reuse existing `components/ui` primitives and shared feature components before creating new abstractions.
- Do not introduce UI fields, filters, or badges unless the required data already exists in the current schema or API contract.
- When using Figma MCP, fetch design context and screenshot first, then translate the design into the repository’s conventions.

## Localization Guidance
- This app uses localized routing under `app/[locale]` and translation files in `messages/`.
- When changing user-facing copy, follow the existing locale structure and update the relevant message files instead of hardcoding text in components unless the current route already does so.
- Keep translations consistent across locales and avoid introducing route-specific wording that cannot be localized cleanly.
- If a component is shared across locales, prefer message-driven copy over inline text.

## UI/UX Guidance
- Mobile-first, touch-friendly, and clear in hierarchy.
- Favor simple, readable layouts over visually dense screens.
- Use the existing design system and component patterns where possible.
- Improve usability without disconnecting the screens from the current implementation.
- Figma or other design mockups are references for direction, not automatic instructions to rebuild the app from scratch.
- When translating design into code, adapt the design to the real routes, data, loading states, empty states, and error handling already present in the project.

## Coding Style & Naming Conventions
- Use TypeScript throughout.
- Default to React Server Components; add `"use client"` only where interactivity requires it.
- Use `PascalCase` for component files, `camelCase` for functions/hooks/utilities, and `kebab-case` for route segments and folder names where appropriate.
- Use 2-space indentation.
- Keep Tailwind class usage organized; use shared helpers such as `clsx` and `tailwind-merge` if already present in the codebase.
- Keep copy text consistent with the locale and feature structure already used in the relevant route.

## Development Commands
- `npm run dev` — start the local development server.
- `npm run build` — create a production build.
- `npm start` — run the production build locally.
- `npm run lint` — run ESLint.
- `npx prisma migrate dev --name <label>` — apply schema changes and create a migration.
- `npx prisma generate` — regenerate Prisma Client.
- `npx prisma studio` — inspect the database locally.

## Testing Guidelines
Baseline validation is lint plus manual verification unless a task explicitly requires automated tests.

At minimum, verify the user flow affected by the change. Common checks include:
1. the target screen renders correctly on mobile width,
2. API-backed data loads without breaking existing states,
3. loading, empty, and error states still work,
4. image upload / scan / recognition related flows still return and display results correctly if touched by the change,
5. saved items, navigation, and detail transitions still work if touched by the change,
6. localized copy still resolves correctly if user-facing text was changed.

If adding automated tests:
- place them near the relevant feature or in the existing test structure,
- use descriptive filenames such as `*.spec.ts` or `*.spec.tsx`,
- focus on critical logic and regression-prone flows.

## Commit & Pull Request Guidelines
- Use short, clear, imperative commit messages.
- Keep one pull request focused on one topic.
- Include Prisma migrations and generated artifacts when schema changes are part of the task.
- In PR descriptions, include:
  - summary,
  - main changes,
  - required setup or migration commands,
  - screenshots for UI changes,
  - linked issue or task if available.

## Security & Configuration Tips
- Copy `.env.example` to `.env` before local setup if needed.
- Configure required secrets such as `DATABASE_URL` and AI provider keys before running server-side features locally.
- Never commit `.env` files or secrets.
- If a secret is exposed, rotate it immediately and update deployment secrets as well.

## Guidance for Agents / Codex
Before making changes:
1. inspect the relevant route, components, API handlers, Prisma schema, and message files;
2. identify whether the requested change is UI-only, data-only, localization-only, or a cross-layer change;
3. preserve existing behavior unless the task explicitly says to change it;
4. avoid introducing speculative features not supported by the current app.

When implementing design-driven changes:
- adapt the design to the real codebase,
- do not blindly mirror mockups,
- keep components reusable,
- keep the result shippable and consistent with the current repository state.