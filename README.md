# Saving on ITR

Helps salaried employees in India file their income tax return with every legal saving, in whichever regime is cheaper. Data stays encrypted in each person's own browser.

**Live app:** https://personal-itr-saver.vercel.app/

- What the app does and why: [REQUIREMENTS.md](REQUIREMENTS.md)
- How the code is organised and the rules for working on it: [CLAUDE.md](CLAUDE.md)

## Run it

Needs Node.js 24.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # run the tests
npm run typecheck  # type check
npm run lint       # lint
```

Deploys to Vercel with the default Next.js settings.
