# Christ for Everyone

Static website at <https://christforeveryone.org>, with the existing canonical
hostname <https://www.christforeveryone.org>.

## Development

Use Node.js 24, then run `npm ci` and `npm run dev`.
Edit `index.html` or the Q&A page in `qa/`; `npm run build` copies the website into `dist/`.
Only site files are published, keeping repository files out of the public assets.
Run `npm test` for deployment and preview isolation checks.

## Deployments

Pushes or merges to `main` deploy the `cfe` Cloudflare Worker.
Opening, updating, or reopening an in-repository PR deploys `cfe-pr-N` at
`https://pr-N.christforeveryone.org`. Closing or merging the PR removes its
Worker, custom domain and its mock tables. Previews remain public and send a `noindex` header, use an orange favicon, and proxy only published Q&A GET APIs. Mock flyer editing uses the shared D1 database with `cfe_pr_N_` table prefixes; no production DB or Vectorize bindings are present. Do not enter real information in previews.

See [Cloudflare setup](docs/cloudflare.md) for credentials and local commands.

## Q&A backend

Cloudflare Vectorize, Workers AI embeddings, and D1 support curated English Q&A
similarity search at `/api/qa/search`. See [Q&A setup and data handoff](docs/qa.md)
for the JSON format, import command, API contract, preview isolation and costs.

The [Questions & Answers page](https://www.christforeveryone.org/qa/) searches the
SUSCopts source collection lexically and provides the original topic tree. Full
query phrases rank above matches on significant individual words. See
[SUSCopts data and lexical search](docs/suscopts-qa.md) for the source import,
D1 migration, ranking rules and local development.

## Homepage flyers

Sign in at [Manage flyers](https://www.christforeveryone.org/admin/) with the
private access code. Choose a JPEG, PNG, or WebP, add an event title and
optionally add details and an HTTPS registration link. **Publish flyer**
makes it public immediately. Large images are resized in the browser.

The newest upload leads unless one flyer is pinned. **Pin first** moves
that flyer ahead of future uploads. **Unpin** restores newest-first order.
Remove past events manually. With one flyer, the navigation controls disappear.
With none, the homepage shows the Bible study on its own.

The Worker creates separate `event_flyers` and `flyer_sessions` tables on
first successful sign-in using the existing D1 binding. Previews use fictional sample flyers and a pre-filled demo sign-in; production credentials and records are not used. Images are limited to 1,400,000 bytes before
base64 encoding to stay within the [D1 row limit](https://developers.cloudflare.com/d1/platform/limits/).
Uploads are stored outside Git and survive code deployments.

The access code is a random 32-byte value encoded as unpadded base64url.
Only its SHA-256 digest (lowercase hex of the UTF-8 code) belongs in the
production `FLYER_CODE_SHA256` variable in `wrangler.jsonc`. To rotate it,
generate a fresh random code, store it privately, and deploy its new digest.
Rotation invalidates existing sessions. Sessions also expire after 12 hours
or on sign-out. Never put the code itself in Git. For local tests use a
separate digest in the ignored `.dev.vars` and local D1.
