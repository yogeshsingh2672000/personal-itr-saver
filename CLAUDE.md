# CLAUDE.md

@AGENTS.md

Guidance for Claude Code when working in this repository.

## Project
A web platform that helps salaried employees in India (the owner, family and friends) file their income tax return (ITR) and claim every legal tax saving, in whichever regime is cheaper. It guides the user through filling in the official portal. It never files the return for them.

**`REQUIREMENTS.md` is the source of truth for scope.** Read it before starting a feature. When the user changes a decision, update that file in the same change.

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Dev server at http://localhost:3000 |
| `npm run build` | Production build (what Vercel runs) |
| `npm run typecheck` | Generates Next.js route types, then runs `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | All tests, once |
| `npm run test:watch` | Tests in watch mode |

Before calling a change done, run `npm run typecheck`, `npm run lint` and `npm test`.

## Tech stack
- **Next.js 16** with the App Router, Turbopack, and Cache Components and Partial Prefetching turned on. **TypeScript** in strict mode. Hosted on **Vercel**.
  - This Next.js version differs from older ones. Read the bundled guide in `node_modules/next/dist/docs/` before using an API you haven't checked (see `AGENTS.md`).
- **Tailwind CSS v4**, loaded through `@tailwindcss/turbopack` in `next.config.ts`. There is no PostCSS config.
- **shadcn/ui** built on **React Aria** (`react-aria-components`), preset `aria-nova`.
  - Add components with `npx shadcn@latest add <name>`. They land in `src/components/ui/`.
  - React Aria buttons use `onPress`, not `onClick`.
- **lucide-react** for icons. Use the `cn` helper from `@/lib/utils`.
- **Vitest 5** with Testing Library and jsdom.
- **Zod** validates request bodies and the stored vault data.
- **hash-wasm** provides Argon2id for the vault.
- Chosen, but added only when first needed:
  - **Motion** for animation
  - **pdfjs-dist** and **tesseract.js** for reading PDFs and OCR, on the server
- **No database, no login, no server-side storage.**
- Ask the user before adding any other dependency.

## Architecture
- **Tax logic runs on the server.** Tax calculation, the savings finder, file parsing, CSV building and reading, mismatch checks and guide generation all live in `src/server/`. Every file there starts with `import "server-only"`.
- **Route handlers are the only way in.** The browser talks to the server only through route handlers in `src/app/api/**/route.ts`. Each handler stays thin:
  1. Validate the request body against a schema.
  2. Call `src/server/`.
  3. Return the result.
- **The server is stateless.** Each request carries all the data it needs. The server works in memory and never stores user data, uploaded files, or logs of either.
- **Request size:** Vercel accepts about 4.5 MB per request. Reject bigger uploads with a friendly message.
- **Client components are UI only.** They never import from `src/server/` and never calculate tax.
- **One exception: the browser vault.** Encryption and storage run in the browser, so the passphrase never leaves the laptop. That code lives in `src/lib/vault/` and contains no tax logic.

Layout (folders appear as features are built):
```
src/
  app/                  pages (UI) and api/ route handlers
  components/           app components, no tax logic
  components/ui/        shadcn/ui components
  components/form/      field components (MoneyField, ChoiceCards, TextField)
  components/vault/     lock screen, vault provider (autosave, auto-lock), session controls
  components/workspace/ the step-by-step screens, live summary, savings finder, result and filing guide
  components/backup/    the Backup dialog (CSV export and import)
  lib/                  shared helpers that are safe in the browser (money, theme)
  lib/tax/              input schema, and result, suggestion and guide types shared by browser and server (no calculation)
  lib/vault/            browser-only encrypted storage
  server/
    rules/<year>/       tax rules data, one folder per financial year
    engine/             tax calculation (pure functions)
    suggestions/        savings finder
    parsers/<source>/   Form 16, AIS, 26AS, pre-filled JSON, CAS readers
    mismatch/           compares the return with AIS, 26AS and Form 16
    guide/              screen-by-screen portal guide
    backup/             CSV export and import
    http.ts             readBody: size limit, JSON and schema check for every route handler
test/stubs/             stand-ins used only by tests
```

## Tax engine
- **Rules are data, not code.** Slabs, limits, rates, rebates, cess, surcharge and section numbers live in `src/server/rules/<year>/` (for example `fy2025-26` and `fy2026-27`). Engine functions take that year's rules as input. Never hard-code a tax number in the logic.
- **Two Acts.**
  - FY 2025-26 follows the Income Tax Act 1961.
  - FY 2026-27 onwards follows the Income-tax Act 2025.
  - Each year's rules carry that year's section numbers. For new-Act years, the UI also shows the old familiar name (for example "old 80C"), because users know those.
- **Cite every value.** Each rule value records its source: the Act and section, the Finance Act, or the CBDT notification or circular. Never guess a rate, limit or section number. If a value can't be confirmed, mark it unverified and tell the user.
- **Money is integer paise.** Never use floating-point rupees. Use `src/lib/money.ts` (`fromRupees`, `formatINR`, `formatINRShort`, `parseINR`) to create, show and read amounts. Rounding follows that year's rules.
- **Always both regimes.** Every calculation returns both regimes side by side, with a step-by-step breakdown the UI can show.
- **Tests are required.** Every change to the engine or the rules comes with unit tests built on worked examples. The owner's already-filed FY 2025-26 return is the main reference test.

## Savings suggestions
- Each suggestion has:
  - a risk tag (`green` or `amber`)
  - its legal basis (the section)
  - the amount it saves
  - its conditions
  - for amber ones, a checklist of the documents to keep
- Choosing an amber suggestion shows a slight warning before it's applied (except in hacker mode).
- **How the finder works.** `src/server/suggestions/catalog.ts` lists every suggestion as a function of the input. `find.ts` measures each one by recalculating the tax with and without it (`without`) and at its most (`most`), in the cheaper regime and in the old regime alone. Kinds:
  - `found`: worked out from what the user entered
  - `check`: a question; the user opens it with "This applies to me"
  - `info`: worth knowing, nothing to enter
- The catalogue's sections and conditions are for 1961-Act years. New-Act years need their own catalogue.
- **Hacker mode.** A per-user switch, off by default, stored in the vault.
  - Ranks suggestions only by rupees saved and ignores how likely a claim is to draw a notice.
  - Applies amber suggestions like green ones, with no warning step.
  - Still shows the document checklist (folded away) and keeps the mismatch check on.
  - Never relaxes the rule below: no fake, back-dated or unprovable claims.
- Never suggest anything that needs fake, back-dated or unprovable documents, or a claim beyond what the user actually did.
- Filing time only: suggestions are based on what already happened that year. No "invest now" advice.

## Data input and parsers
- Manual entry forms are the base. Every parser fills the same data model.
- Every imported value stays editable and shows where it came from: Form 16, AIS, 26AS, pre-filled data, CAS, or "you".
- Parsers are versioned by source and year, because the file formats change every year.
- Uploaded files are processed in memory on our own server only, then discarded. No paid or outside APIs, no cloud OCR, no AI services.
- Never log in to or scrape the IT portal.

## Browser vault (storage and encryption)
- **Users.** A browser can hold several users. Each one has:
  - a random ID, like `ITR-7K3M-Q9XA-2PDF`, made with `crypto.getRandomValues`
  - an optional label, like "Mom"
  - its own passphrase
- **The lock screen.** It looks like a login: pick a user ID and enter the passphrase.
  - "Start fresh" creates a new user with a new passphrase.
  - A user can be deleted from the lock screen after confirming.
- **What's stored.** `localStorage` holds only the user ID, label, salt, KDF parameters and ciphertext. Everything else (names, PAN, amounts) is inside the ciphertext.
- **Cipher.** AES-256-GCM through Web Crypto, with a fresh random 12-byte IV on every save.
- **Key.** Derived from the passphrase with Argon2id (hash-wasm), using a random 16-byte salt per user. Store the KDF parameters with the vault so they can be raised later.
- **No home-made crypto.** Never write our own cipher, and never store the passphrase or the key. The key stays in memory only while the vault is unlocked.
- **Wrong passphrase.** A failed GCM decryption means a wrong passphrase. Say "Wrong passphrase" and nothing more.
- **Forgotten passphrase.** Nobody can recover the data. The lock screen must say so plainly and point to Start fresh plus CSV import.
- **Auto-lock.** Lock when the tab is closed or reloaded, and after 15 minutes of no activity.
- **Schema version.** The decrypted data carries a schema version (now 2). Write a migration in `src/lib/vault/data.ts` whenever its shape changes, with a test that an old vault still opens.

## CSV backup
- Export and import use readable, unencrypted CSV. This is the user's choice. On export, show a one-line note that the file isn't encrypted.
- **Format:** one row per value (`tax_year, section, field, value`), with a format-version row at the top so old backups still import.
- **Import:** validate every row, and list the rows that failed. Never drop bad rows silently.

## Security and privacy
The app handles PAN, salary and other financial data.
- There are no accounts. Anyone with the link can open the app, but they only ever see data in their own browser.
- Data sent to the server for calculation travels over HTTPS, is used in memory and is never stored.
- Never log PAN, Aadhaar, names, amounts or file contents, and never put them in URLs.
- Never send user data to an outside service.
- Load no third-party scripts (no analytics, no tag managers), because any script on the page can read `localStorage`.

## UI and experience
The UI must feel polished and engaging, so entering numbers never feels like a chore.
- **Short steps.** One topic per screen, grouped like the portal's sections, with a progress indicator.
- **Skip what doesn't apply.** Start with a few yes/no questions (rental income? sold shares? freelance work?) and hide sections that don't apply.
- **Live summary panel.** It shows tax under both regimes and the savings found, and updates as values are entered (with debounced server calls).
- **Help on every field.** Each field has:
  - a plain-English label
  - a short "What is this?" hint that says where to find the number (for example "Form 16, Part B")
  - a worked example with numbers, through the `example` prop (for example "₹20,000 a month → enter 2,40,000")
- **No legal wording.** Write for someone who has never read the Act. Put a section number in brackets after the plain name, like "Health insurance (80D)", only when it helps match Form 16. Every line of the result breakdown carries a plain-English `note`.
- **Friendly validation.** Check values inline as the user types, with friendly messages. Never clear what the user typed.
- **Autosave.** Never lose entered data.
- **Indian number format.** Amounts are shown as ₹1,23,456, with lakh and crore for large values (₹12.5 lakh).
- **Purposeful motion.** Keep animations short (under about 250ms), like counting up a newly found saving. Respect `prefers-reduced-motion`.
- **Subtle celebrations.** Mark real milestones, like finishing a section or finding a saving, without overdoing it.
- **Responsive.** Works from phone to desktop. Build phone first, then widen.
  - Phone (below `md`): one column, progress bar and a "jump to step" menu on top. A bar fixed to the bottom holds the tax totals and the Back and Continue buttons, so moving between steps never needs a scroll. Continue submits the step's form through the `form` attribute.
  - Tablet (`md`): the summary moves to a side panel.
  - Desktop (`lg`): the step list appears on the left as well.
  - No sideways scrolling at 375px. Tap targets at least 40px tall.
  - Check every screen at 375px, about 820px and 1440px wide, in both themes.
- **English only.**

## Theme
- **Choices.** Light, Dark and System, with **System as the default**. The choice is saved in `localStorage` under `theme`. It's a display preference, not user data, so it isn't encrypted.
- **No flash.** `themeInitScript` in `src/lib/theme.ts` runs in `<head>` before the first paint and sets the `dark` class on `<html>`. Keep it in sync with `applyTheme`. Don't add next-themes.
- **The switcher.** `ThemeSwitcher` (`src/components/theme-switcher.tsx`) re-applies the class after React's development remount, follows the OS while on System, and syncs across tabs.
- **Tailwind.** The `dark:` variant is `@custom-variant dark (&:is(.dark *))` in `src/app/globals.css`.
- **Colours.** Colours are CSS variables in `globals.css`. No hard-coded colours in components.
- **Check both.** Check every screen in both themes.

## Accessibility (keyboard first)
Aim for WCAG 2.2 AA on the main flows where practical. Every main flow must work with the keyboard alone.
- Prefer React Aria components. They already handle focus, keyboard and ARIA.
- Use semantic HTML: real `<button>`, `<a>`, `<label>`, `<fieldset>`/`<legend>`, and headings in order.
- Show a visible focus ring in both themes (`focus-visible`). Never remove outlines without a replacement.
- Keep the tab order logical. No positive `tabindex`.
- Keys:
  - Enter continues a step.
  - Esc closes dialogs and popovers.
  - Arrow keys move within radio groups, tabs and menus.
- Dialogs trap focus and return it to the trigger when closed.
- The root layout has a "Skip to content" link that targets `<main id="main">`. Keep it.
- Announce live tax updates with `aria-live="polite"`, debounced, not on every keystroke.
- Never rely on colour alone. Risk tags and errors also use text and an icon.
- Keep text contrast at least 4.5:1 in both themes.

## Testing
- Put tests next to the code they cover: `money.ts` → `money.test.ts`.
- **Environments.** Tests run in Node by default. Component tests start with `// @vitest-environment jsdom` and call `cleanup()` in `afterEach`.
- **`server-only`.** It's stubbed in `vitest.config.mts`, so server modules can be tested directly.
- **The `@/` alias.** It's set in `vitest.config.mts`. The Vite React plugin isn't used: it conflicts with shadcn's Babel version, and JSX compiles without it.
