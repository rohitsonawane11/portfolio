# 04 — Site structure

What the site is made of, and what each page owes the reader. Describes the structure as built, and marks gaps as **Gap** where the page does not yet meet it.

All user-facing copy is sourced from [src/data/portfolio.ts](../src/data/portfolio.ts). Pages render that data; they do not carry their own prose.

## Page inventory

Five rendered pages, from three route files plus a 404.

| #   | URL                   | Route file                                                              | Rendering                      |
| --- | --------------------- | ----------------------------------------------------------------------- | ------------------------------ |
| 1   | `/`                   | [src/app/page.tsx](../src/app/page.tsx)                                 | Static                         |
| 2   | `/projects/clinzo360` | [src/app/projects/[slug]/page.tsx](../src/app/projects/[slug]/page.tsx) | SSG via `generateStaticParams` |
| 3   | `/projects/openforms` | same route                                                              | SSG                            |
| 4   | `/resume`             | [src/app/resume/page.tsx](../src/app/resume/page.tsx)                   | Static                         |
| 5   | any unmatched path    | [src/app/not-found.tsx](../src/app/not-found.tsx)                       | Static 404                     |

Two non-page assets are also public: `/icon.svg` (favicon) and `/rohit-sonawane-resume.pdf` (the résumé download).

Adding a project means adding an entry to `projects` in `portfolio.ts`. It does not mean adding a route.

## Rules that apply to every page

1. **Readable without JavaScript.** Every piece of portfolio content must be reachable as plain HTML. The game is an enhancement on top, never a prerequisite.
2. **One `<h1>`**, matching the page's purpose.
3. **`id="main-content"`** on the `<main>` element, so the skip link in [layout.tsx](../src/app/layout.tsx) works.
4. **No unverified claims.** Unavailable links stay as `TODO_` values so `configuredLink()` renders them disabled rather than dead. No invented metrics, employers, dates, or compliance claims.
5. **Shared chrome** comes from the layout: skip link, `Navbar`, `Footer`. Pages do not re-implement them.

---

## 1. `/` — Home

The whole portfolio. Everything a reader needs is on this page; the other pages are depth, not prerequisites.

Two modes share it:

- **Hero** ([Hero.tsx](../src/components/game/Hero.tsx)) — the pixel-art world. On desktop it offers the playable game; on phones it defaults to static and the game is opt-in. Phaser is dynamically imported and never loads on mobile by default.
- **Quick portfolio** ([QuickPortfolio.tsx](../src/components/portfolio/QuickPortfolio.tsx)) — the full static content below the hero, wrapped in `#quick-portfolio`.

### Sections, in order

| Anchor        | Heading                          | Must contain                                                                                                         |
| ------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| _(hero)_      | `HI, I'M ROHIT.`                 | Name, role, one-line positioning, and the choice: start the game, or jump to the static portfolio.                   |
| `#projects`   | Small details. Real engineering. | One `ProjectCard` per entry in `projects`. Each card links to its case study.                                        |
| `#about`      | Curious mind. Builder at heart.  | `profile.headline`, `profile.description`, and the three `highlights`.                                               |
| `#skills`     | Tools for the next challenge.    | Every `skills` group, rendered as grouped tags with an icon per group.                                               |
| `#experience` | The journey so far.              | `experience.summary`, education line, and the full role timeline — company, title, period, bullets.                  |
| `#contact`    | Great things start with a hello. | `ContactLinks`: email, GitHub, LinkedIn, résumé. Configured ones are links; unconfigured render visibly unavailable. |

The navbar links to five of these anchors (`navigation` in `portfolio.ts`). `#projects` is reachable from the nav and from the hero.

### Game layer

When the game runs, six checkpoints map onto the same content, so nothing is game-only:

| Checkpoint   | World name         | Opens                           |
| ------------ | ------------------ | ------------------------------- |
| `about`      | Welcome Meadows    | headline + description          |
| `skills`     | Skill Forest       | skills groups                   |
| `clinzo360`  | Clinzo Castle      | project panel + case-study link |
| `openforms`  | OpenForms Workshop | project panel + case-study link |
| `experience` | Career Mountains   | condensed role timeline         |
| `contact`    | Contact Kingdom    | contact links                   |

Panels are real HTML dialogs ([QuestPanel.tsx](../src/components/game/QuestPanel.tsx)) with focus trapping and Escape-to-close — not canvas-drawn text.

---

## 2–3. `/projects/[slug]` — Case studies

One page per entry in `projects`. Depth for a reader who has decided they are interested.

**Must contain**

- `<h1>` with the project name, plus number, location, scope and status.
- Tagline and description.
- The `sections` array rendered in order. Clinzo360 uses: Problem, Role & scope, Architecture, Security & tenancy, Workflow prototypes, Technical decisions. OpenForms uses: Role & scope, Form model, API design, Validation, Responses, Architecture.
- The stack as tags, and the highlights list.
- Live-site and GitHub links **when configured**; otherwise rendered disabled with the shared unavailable label.
- A way back to the rest of the site.

**Must not contain** user counts, uptime, performance numbers, or compliance claims that are not evidenced. Prototype work must read as prototype.

**Gap** — all four project links are still placeholders: `TODO_ADD_CLINZO360_URL`, `TODO_ADD_CLINZO360_GITHUB`, `TODO_ADD_OPENFORMS_URL`, `TODO_ADD_OPENFORMS_GITHUB`. Both pages currently show "coming soon" in place of every external link.

**Gap** — neither case study has screenshots. Any added must use synthetic data, with no patient or otherwise private information.

An unknown slug falls through to the 404.

---

## 4. `/resume` — Résumé

A landing page for the résumé, not a duplicate of it.

**Must contain**

- `<h1>Résumé</h1>`.
- A short summary of the career so far, read from `experience.summary`.
- A link to the PDF when `profile.resume` is configured; the placeholder notice when it is not.
- A way back to `#experience`.

The navbar's Résumé button links straight to the PDF when configured, so this page is the fallback path and the no-JavaScript route to the download.

The published PDF is generated from the same confirmed content as the site — see [plans/02](02-verified-content.md). It is deliberately narrower than a résumé sent directly to an employer.

---

## 5. 404

Any unmatched path, including unknown project slugs.

**Must contain** the `OFF THE MAP · 404` eyebrow, an `<h1>` in the world's voice, one line of explanation, and a link home. Nothing else — it is a dead end that points back, not a second navigation surface.

---

## Site-wide gaps

These are site-level, not owned by any single page:

- **No `metadataBase`.** Open Graph and canonical URLs stay relative, so link previews will not resolve correctly once deployed. Flagged in [plans/03](03-vercel-release.md).
- **No `sitemap.ts` or `robots.ts`** in `src/app`. `robots` is set to index/follow in metadata, but there is no sitemap for crawlers.
- **No Open Graph image.** `openGraph` declares title, description and type, but no `images`, so shared links render without a preview card.
- **No per-page canonical URLs.**

## Checklist before calling the structure done

- [ ] Every section above renders with JavaScript disabled.
- [ ] Every page has exactly one `<h1>` and a working skip link.
- [ ] No `TODO_` value reaches an `href`.
- [ ] Each project in `projects` has a reachable case study, and each case study has a way back.
- [ ] The résumé is reachable from the navbar, the contact links, and `/resume`.
- [ ] An unknown project slug renders the 404.
