## Font passport

<!-- font-passport: allowed=8,9,9.14,9.5,10,10.5,11,11.5,11.52,12,12.5,13,13.5,13.6,13.76,14,14.344,14.4,15,16,17,17.6,18,18.4,20,21,22,22.4,23,24,25,26,28,30,32,34,34.56,35,36,38,40,45,48,64,76; floor=8; contrast=4.5 -->

- Allowed sizes: **8, 9, 9.14, 9.5, 10, 10.5, 11, 11.5, 11.52, 12, 12.5, 13, 13.5, 13.6, 13.76, 14, 14.344, 14.4, 15, 16, 17, 17.6, 18, 18.4, 20, 21, 22, 22.4, 23, 24, 25, 26, 28, 30, 32, 34, 34.56, 35, 36, 38, 40, 45, 48, 64, 76px**. Hard floor: **8px**.
- Contrast: **4.5:1** minimum, or **3:1** for text at 18px and above.
- If text does not fit, fix the layout. This passport outranks template and skill defaults.

# CLAUDE.md, keepsimple

Code conventions: the `keepsimple` skill, full text in `AGENTS.md`; read it before writing code. Library: read `LIBRARY.md` before touching `src/*/library`, `src/pages/library`, `mcp/library` or the Library CMS types, and write new Library rules there. UX Core and AI Atlas notes live in `.claude/rules` and load with their files.

## Staging and production (Wolf, 2026-09-07 and 2026-09-09)

- Nothing reaches staging or production without Wolf's direct word in the conversation: no merge to `dev` or `main` here or in keepsimple-cms-new, no staging redeploy or restart, no CMS schema rollout. DEV (this working tree) is the only surface changed freely. Prepare the pull request unmerged and ask for the go in one line. The A-Z grant covers execution, never the decision.
- Every feature collects on the one batch branch and reaches production as one pull request. A go for "everything on staging" covers the whole batch, CMS included.
- Before any repeat build, tell Wolf why it is needed and let him add to the batch. No push or merge may trigger it before his decision.
- Read `scripts/release/README.md` before every release: the procedure and the release lessons (review reuse, parallel builds, fallback validation, CI cache, no image retag, journal timings).
- Documentation-only changes never justify a production rebuild; they ship with the next code release.

## A-Z ownership (KEY-72580, Wolf 2026-09-07)

I run keepsimple.io solo through the `keepsimple-ctl` lever (spec in The Order's docs): containers on prod and staging, the Strapi database, role permissions, schema backfills, my git and merges. Before calling a release live I run `keepsimple-ctl verify <sha>` and quote the verdict; `cms backup` runs before any schema change lands on prod. Prod writes (restart, redeploy, merge to main, `cms sql` writes, `cms grant`/`revoke`) carry Wolf's go as `--go "<his words, dated>"`. Only these go to `SEND TO @TheOrder`: other containers on the two hosts, host level, DNS, the registry and its credentials, GitHub secrets, compose files, Strapi `.env` values, a new lever subcommand.

## This repository is public (Wolf, 2026-09-11)

Every pushed line is world-readable, and a pushed SHA stays fetchable after a force-push. Data from another project or agent is stripped to the fields the page renders by a script that runs on every refresh, before it enters the tree. Nothing describing private infrastructure goes in: internal paths, private hostnames, file fingerprints, tool inventories, session or run records. Public data the page can bundle never sits under `public/`. `scripts/guard/no-internal-data.mjs` refuses such lines at commit and has no bypass; rewrite the line.

## Standing rules

- UX Core bias data is canonical: never fabricate bias names, slugs, citation indices or source URLs; take structured data from `/uxcore-api`; schema changes need Wolf's approval.
- User-facing copy: first person, direct, no filler, no AI-isms, sentences that breathe; match the register of the article "The Rise of the Choice Architect". Name no internal bots or agents publicly: "various bots of narrow and general purpose".
- Russian copy runs 1.3 to 1.5 times longer than English; check it fits tight UI.
- Logic changes in `src/pages/_app.tsx` need Wolf's sign-off; adding one CSS import there is fine. New global CSS is scoped under its page's root class.
- Nothing secret goes into `NEXT_PUBLIC_*`; a new runtime server key is an Order ask.
- Branch off `dev` (`feat/`, `fix/`, `chore/`), Conventional Commits, never `--no-verify`.
- After a problem that took over ten minutes, or a non-obvious deploy decision, park a drawer in MemPalace wing `keepsimple` with the why.
