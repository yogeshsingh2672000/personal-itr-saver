# Saving on ITR: Requirements

Version 0.6, updated 2 Dec 2026. The tech stack and coding rules are in `CLAUDE.md`.

## Goal
Make income tax return (ITR) filing easy for salaried employees and claim every legal tax saving, in whichever regime is cheaper.

## Users
- You plus family and friends. Everyone uses the app in the browser on their own laptop.
- There are no online accounts and no database. Each person's data is stored only in their own browser, encrypted with their passphrase.
- One browser can hold several users, for example you, your mother and your father on your laptop. Each user has their own passphrase.
- Each user is calculated separately. There is no optimisation across family members.

## Scope
- **Return types:** ITR-1, ITR-2, ITR-3 and ITR-4 (all individual returns). The platform covers everything the official portal covers for individuals:
  - salary
  - house property
  - capital gains
  - ESOP/RSU and foreign assets
  - business or profession, including presumptive tax and F&O
  - other sources
- **Tax years:**
  - FY 2025-26, under the Income Tax Act 1961
  - FY 2026-27 onwards, under the Income-tax Act 2025
  - One engine handles all years. Each year's rules (slabs, limits, section numbers) are stored as versioned data, not hard-coded.
- **Language:** English only.

## Features

### 1. Data input (free sources only)
| Source | How it gets in |
|---|---|
| Manual entry | Forms that mirror the portal screens. This is the base: every imported value lands here and can be edited. |
| Pre-filled data (IT portal) | Upload the JSON file |
| AIS / TIS | Upload the PDF or JSON file |
| Form 26AS | Upload the PDF or text file |
| Form 16 | Upload the PDF. Scanned copies are read with OCR. |
| Mutual fund CAS (CAMS/KFintech, NSDL/CDSL) | Upload the PDF |
| Stock and F&O gains | Manual form. There are no broker-specific readers. |

### 2. Tax calculation
- Calculates both regimes every time and shows them side by side.
- Recommends the cheaper regime. When both cost the same, it recommends the new regime (it needs no investment proofs).
- Shows a step-by-step breakdown for each regime, with the section behind each line.
- Updates live as values are entered.
- **Deadlines (FY 2025-26):** the old regime is only available on a return filed by the due date. A belated return (by 31 Dec 2026) is taxed under the new regime. A revised return can be filed until 31 Mar 2027.

### 3. Savings finder (at filing time only)
- Finds every exemption, deduction, loss set-off and carry-forward the person can legally claim, based on what already happened during the year.
- It does not do year-round planning.

### 4. Risk tags on every suggestion
- **Green:** clearly settled in law.
- **Amber:** legal but often questioned by the tax department. Choosing one shows a slight warning plus a checklist of the documents to keep.
- The platform never suggests anything that needs fake or unprovable documents.
- **Hacker mode** (a switch for each user, off by default):
  - The savings finder cares only about the rupees saved. It ignores how likely a claim is to get a notice from the tax department.
  - Amber suggestions are ranked and applied like Green ones, without the warning step.
  - The document checklist still shows, folded away: if a notice does come, the documents are what win it.
  - It still only claims what actually happened. A made-up claim isn't a saving: the department reverses it and adds a penalty of 200% of the tax (section 270A).
  - The mismatch check stays on. Income the department already knows about (AIS, 26AS) is added back automatically, with interest, if it's left out.

### 5. Mismatch check
- Before filing, compares the return with AIS, 26AS and Form 16.
- Flags every difference, because mismatches are the main reason people get notices.

### 6. Filing guide
- Gives screen-by-screen instructions that match the official portal, with every value to enter and a copy button for each.
- Works out the filing situation from today's date: on time (139(1)), late (139(4), new regime only, late fee) or revised (139(5), fee after 31 December). Says plainly when a deadline has passed.
- Checks that ITR-1 fits, and says when another form is needed.
- The user ticks off each screen as they go.
- The user enters the values and submits the return themselves.

### 7. History
- Keeps each person's previous years in their browser, because some losses can be carried forward for up to 8 years.

### 8. Lock screen and encryption
- The app opens on a screen that looks like a login: pick your user ID and enter your passphrase.
- **First visit:** the app creates a random user ID, for example `ITR-7K3M-Q9XA-2PDF`, and asks you to set a passphrase.
- **Start fresh:** creates a new user ID with a new passphrase. Existing users stay until you delete them from the lock screen.
- **Encryption:** all data is encrypted with AES-256, using a key made from the passphrase inside the browser. The passphrase never leaves the laptop and is never stored.
- **Forgotten passphrase:** nobody can recover the data. Use Start fresh, then import your last CSV backup.
- **What's not encrypted:** only the user ID and an optional label (like "Mom") are stored unencrypted, so don't put names or PAN in the label.
- **Auto-lock:** the app locks again when the tab is closed or after 15 minutes of no activity.

### 9. CSV backup
- **Export:** downloads the logged-in user's data (all years) as a readable CSV that opens in Excel. A short note reminds you that the file isn't encrypted.
- **Import:** loads a CSV backup into the logged-in user, for example on a new laptop. It first shows what it found and every row it couldn't read, then replaces the data only when the user confirms.

## Look and feel
- **Themes:** light and dark, switchable. The default follows the system setting.
- **Engaging UI:** entering values should never feel boring. That means short steps, live tax and savings updates, plain-English help and subtle motion.
- **Plain English with examples:** no legal wording. Every field explains what it is and where to find the number, and gives a worked example with numbers. The result explains every line of the calculation.
- **Keyboard access:** the main flows work with the keyboard alone. The aim is most of WCAG 2.2 AA, not necessarily all of it.
- **Responsive:** works on phones, tablets and desktops. On a phone, the tax summary and the Back and Continue buttons stay in a bar at the bottom of the screen, so nobody has to scroll to move on.

## Out of scope for now
- Direct e-filing through ERI, and generating an upload-ready ITR JSON file
- Year-round tax planning
- Optimisation across family members
- Online accounts, a database, or storing anything on the server
- Recovering a forgotten passphrase (impossible by design)
- Paid data sources: Account Aggregator, cloud OCR or AI reading, broker APIs
- Logging into or scraping the IT portal on the user's behalf
- Hindi or other languages

## Known risks
- **Form layouts change:** ITR forms and file formats change every year, and the 2025 Act changes section numbers and form layouts. File readers and rules must be versioned by tax year.
- **New-Act forms not out yet:** forms for FY 2026-27 (the first year under the new Act) won't be final until the department releases them (expected 2027). The guide for that year can only be finished after that.
- **Budget updates:** tax rules change with every Budget (February), so the rules data must be updated each year.
- **Form 16 layouts:** Part B of Form 16 looks different for each employer.
- **Data loss:** clearing browser data deletes everything, and a forgotten passphrase can't be recovered. A recent CSV export is the only backup.
- **CSV backups aren't encrypted:** anyone who gets the file can read the PAN and salary details in it.
- **Data in transit:** each calculation sends values to our Vercel server over HTTPS. The server uses them in memory and keeps nothing.
- **Upload size:** Vercel accepts about 4.5 MB per request, so very large scanned PDFs may need to be compressed first.

## Tech stack
Next.js (App Router, TypeScript) and Tailwind CSS, hosted on Vercel. All tax logic runs on the server behind route handlers. The full list is in `CLAUDE.md`.
