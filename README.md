# Freehand Store

Custom Freehand brand website for **https://freehandstore.com**. Existing visual identity, logos, illustration artwork and section order are retained. English and Arabic, responsive layout, original-image motion, registration by kit and a separate future Mystery Box interest.

## Local development

Node.js 24, npm, no application dependencies:

```sh
npm ci --ignore-scripts
npm run dev
```

`site/` contains the editable website. Saving source changes rebuilds the local preview; refresh the browser afterward. `dist/` is generated and is not committed. `api/waitlist.mjs` is the server-only Vercel registration endpoint. Its secrets never enter browser code.

```sh
npm run verify            # syntax, behavior tests, preview build, asset checks
npm run build:production  # also requires registration backend configuration
```

## Source layout

| Directory | Purpose |
| --- | --- |
| `site/` | Editable HTML, CSS, JavaScript and optimized website assets |
| `brand/original/` | Complete original identity pack, including SVG/PNG logos and illustrations |
| `brand/animations/` | All three supplied GIF animations and smaller lossless animated WebP variants |
| `api/` | Vercel endpoint for registrations |
| `supabase/` | Database migrations and optional Supabase Edge Function |
| `scripts/` | Reproducible build, dev server and build validation |
| `tests/` | Form/client/backend/deployment checks |
| `docs/` | Deployment, domain and maintenance notes |

The website defaults to the original artwork with independent CSS motion. The supplied GIFs are preserved as alternate animation assets; they have different proportions/backgrounds, so they are not silently substituted into the approved design. Brand source files and alternate animations are kept in Git rather than sent with every page request.

## GitHub → Vercel → domain

Target repository: `elshenaw/freehand-store` (private). Vercel team: `digitboxtech-7415s-projects`. These are intended targets until the handoff receipt in `docs/DEPLOYMENT_STATUS.md` confirms remote creation/linking.

1. Create/import the private GitHub repository and push the reviewed `main` branch.
2. Import that repository into Vercel as `freehand-store`; framework **Other**, root **repository root**. `vercel.json` defines the install/build/output settings.
3. Vercel runs `npm run verify` and serves `dist/`, plus the server endpoint in `api/`.
4. Feature branches receive Preview deployments. `main` is the production branch.
5. Configure the domain on the same Vercel project once. Later updates change that project's deployment; the domain stays attached.

No deployment credentials are stored in the GitHub workflow. CI runs tests; native Vercel Git integration handles deployments. The Vercel build runs those checks again before release. Do not assume the separate GitHub check alone blocks a Vercel deployment.

## Registration configuration

Configure `.env.example` keys in Vercel's **Environment Variables**, not in source:

- `SITE_URL=https://freehandstore.com`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `WAITLIST_RATE_SALT` — strong server-only random value
- `ALLOWED_ORIGINS` — optional additional exact origins

The default endpoint is same-origin `/api/waitlist`; this keeps frontend configuration independent of the Supabase project URL. Alternatively set `WAITLIST_ENDPOINT` to a deployed HTTPS Supabase Edge Function.

Production builds intentionally fail if the backend is unconfigured. Preview builds may show an explicitly unavailable signup button. A successful frontend build does not prove real PostgreSQL persistence: apply/inspect the migrations in the intended project and complete a real signup/duplicate/unauthorized-read check before release.

The two migrations are prepared and have not been applied by this preparation work. Do not blindly run them against an existing schema: inspect for naming collisions and existing records first. Registration records include email, optional normalized phone, optional WhatsApp opt-in, kit/Mystery interest, language, source and dates. Public visitors cannot read contact records. Additional interests are retained; repeat submissions do not overwrite previously saved contact/consent data.

The admin dashboard/export is a later feature. Keep it behind administrator authentication and export phone values as text. No campaign emails or WhatsApp messages are sent by this project.

## Performance and security

- Lossless WebP versions of the original illustrations, with exact original files retained.
- Fingerprinted assets, scripts and styles so updates cannot mix cached old/new files.
- Long CDN caching for versioned media; homepage revalidates.
- Local fonts/fallbacks, no third-party font scripts or application packages.
- Lazy images, fixed illustration slots, viewport-based animation pause and reduced-motion support.
- Canonical/OG metadata, sitemap, robots, branded 404, `www` → apex redirect.
- Content Security Policy and standard security headers in `vercel.json`.
- Preview robots disallow indexing; production robots advertise the canonical domain.

See `docs/DEPLOYMENT.md` for DNS and release steps. Domain purchase, nameserver changes and billing changes are not part of this repository setup.
