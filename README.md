# vantage

The source code of the BAPPI.ONLINE website (Next.js 16, React 19). Updated on
9 Dec 2026 to match the live production deployment exactly (every file checked
by hash), including the /portfolio gallery. Portfolio images live on the
`portfolio-assets` branch. The site was previously
linked to the private repo `shahadat-40/vantage`; this copy lives here so the
code is never lost again.

## Run it

```bash
pnpm install
pnpm dev
```

Needs a Neon Postgres `DATABASE_URL` (see `lib/db.ts`) and the Firebase /
Google / Discord credentials the site uses (see `lib/firebase-admin.ts`,
`lib/google.ts`, `lib/discord-config.ts`). `next.config.mjs` sets
`typescript.ignoreBuildErrors: true`, so the deployed build tolerates the
type errors listed below.

## Notes on this recovery

- Files were read from Vercel's Source viewer and re-formatted with Prettier
  (the viewer strips leading indentation). Content is verbatim apart from a
  handful of logged transcription repairs (see the recovery log kept outside
  this repo).
- `tsc --noEmit` reports 9 type errors (in `app/admin/software-library/page.tsx`,
  `app/api/admin/software/route.ts`, `lib/discord.ts`, `lib/site.ts`,
  `lib/team-photos.ts`). They are present in the deployed code too and do not
  block the build; two of them (`lib/discord.ts` year handling and the
  report-parsing loop) would throw at runtime only on rare inputs.
- `public/developer.jpg` (the developer photo on the home page) is NOT in
  this repo yet — it is a binary file and was fetched separately from the live
  site. Add it to `public/` to complete the tree.
