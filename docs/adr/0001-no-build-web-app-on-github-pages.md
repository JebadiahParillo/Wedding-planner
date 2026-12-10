---
summary: The app is plain HTML, CSS and ES modules with no build step and no runtime dependencies, served from GitHub Pages.
---
# No-build web app on GitHub Pages

Hosting superseded by [ADR 0005](0005-host-the-app-on-the-cloudflare-worker.md):
the app now lives on the Cloudflare Worker. The no-build part stands.

The MVP is a one-day bet for one iPhone, so the app is plain HTML, CSS and
vanilla JavaScript ES modules in `app/`, served as is from GitHub Pages and
cached by a hand-written service worker. No framework, no bundler, no runtime
dependencies; Playwright is the only dev dependency. A future reader may
expect React or Vite; this is deliberate: nothing to install, upgrade or break,
and Safari runs the files as written.

## Considered Options

- Vite + React or Svelte: a build step and a toolchain for three screens.
- Preact + htm vendored as one file: no build, but a library to learn for little gain.
- Cloudflare Pages or Netlify: free from a private repo, but another account.

## Consequences

- GitHub Pages on the free plan needs the repo public; Jeb chose that on 2026-12-09. The code and URL are
  public; guest data never is (it lives only on the phones).
- If the app outgrows vanilla modules, adding a build step later is cheap;
  the plan module stays the same.
