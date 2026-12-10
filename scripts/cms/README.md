# CMS migration inventory

Read-only first stage. Run `node --test scripts/cms/inventory.test.cjs` and `node scripts/cms/inventory.cjs /absolute/new/archive-directory` from repository root. Archive contains original Git HTML and live HTTP HTML, exact SHA-256, redirects and sitemap membership. Client-loaded images and rendered DOM still require separate capture; this is not an import or CMS editor. No live database writes. Keep archives outside Git and public output. Inspect sitemap-origin errors instead of automatically rewriting URLs.
