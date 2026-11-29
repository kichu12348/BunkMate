# BunkMate PWA

A mobile-first port of the Expo app using TanStack Start, Bun, and Cloudflare Workers. It includes attendance and conflict resolution, the absentee report, duty leave, student alerts, assignments, surveys, the Public Forum, KTU Results, and switching between saved student accounts. Both apps share request contracts, attendance logic, and theme tokens through `../packages/core`. The Get app menu offers the official Android APK and Safari home-screen installation for iPhone and iPad.

## Local development

Use Bun for package installation and scripts and Node.js 22.18 or later for Cloudflare tooling.

1. Run `bun install --frozen-lockfile` from the repository root, then change to `web/` for the following commands.
2. Copy `.dev.vars.example` to `.dev.vars`. Set `BUNKMATE_API_URL` to the same student API origin as `EXPO_PUBLIC_API_URL` in the root `.env.local` file. Restart Vite after changing `.dev.vars`. Generate a key with `bun -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'))"` and set `BUNKMATE_SESSION_KEY` to that value.
3. To enable the campus features, set `BUNKMATE_FORUM_URL` from `EXPO_PUBLIC_INSIGHTS_URL`, `BUNKMATE_KTU_URL` from `EXPO_PUBLIC_KTU_SCRAPER_BASE_URL`, `BUNKMATE_KLIPY_URL` from `EXPO_PUBLIC_KLIPY_API_URL`, and `BUNKMATE_KLIPY_KEY` from `EXPO_PUBLIC_KLIPY_API_KEY`. Keep the real values in the ignored Worker file.
4. Apply the local D1 migration with `bun run cf d1 migrations apply 00000000-0000-4000-8000-000000000001 --local --dir migrations --persist-to .cloudflare/state`.
5. Run `bun run dev` and use the local address Vite prints.

Run `bun run build` followed by `bun run preview` to test the service worker, installation, or offline behavior. Browser smoke testing requires a secure context. Use localhost or an HTTPS Worker preview.

## Exam seating

Open `/seats` and sign in with a BunkMate account. Students select a published date and search by registration ID. An exam date can have separate forenoon and afternoon publications.

Set `BUNKMATE_SEATING_ADMINS` to a comma-separated list of existing BunkMate usernames in the ignored local Worker file or as a deployed Worker secret. The **Upload notice** tab is available to those accounts. Before publishing the feature, apply the `0002_exam_seating.sql` migration to the target D1 database.

Admins can upload JPEG, PNG, WebP, or PDF files for one exam sitting, up to sixteen pages and 15 MB per file. The Worker submits each file to our private Hugging Face ZeroGPU Space running PaddleOCR-VL 1.6, and the browser polls for its draft. The importer reads HTML table cells and row spans, preserving registration order and printed subject counts. Review the rosters and printed totals, fill in any covered room labels, and publish the corrected draft. Replace a publication by importing all its rooms again and confirming the replacement.

Apply migrations through `0004_seating_import_results.sql`. Set `BUNKMATE_HF_TOKEN` and `BUNKMATE_OCR_SPACE_URL` in the ignored `web/.dev.vars` file for local development and as Worker secrets for deployment. Use a Hugging Face token with access to the private Space; a token limited to read access to that Space is sufficient. The Space source lives in `services/seating-ocr` in the monorepo. Keep the Space private. The token and Gradio file paths stay in the Worker. No Baidu account or API is used.

D1 retains account-bound import IDs and extracted drafts for one hour, with expired records removed on the next upload. The Space deletes processed files and expires abandoned upload cache files after ten minutes. Completed files appear in the review form immediately, so a later failed upload can be retried while retaining the completed drafts. Stopping reading cancels browser requests; a submitted GPU job may still finish. ZeroGPU's free daily GPU allowance and queues apply; avoid very long PDFs that exceed the 120-second allocation per call.

The default estimate uses three columns and six rows, with two students per bench. Registration order runs front to back down one column, then continues at the front of the next column. Departments are extracted from registration IDs (AM, CS, EC, EE, including lateral-entry IDs), independently of subject rosters. Each bench receives at most one student from each department. The allocator serves the largest remaining department queues first while preserving printed order within each department; seats can remain empty. Admins can choose three seats, change the actual row/column counts, or show only the room. A department with more students than benches blocks seat estimates until the layout is corrected or estimates are disabled. Older publications retain room allocations and need republishing to regenerate estimates with this rule. Numbered rooms use the hundreds digit for the floor, starting with 100s on the ground floor. Named rooms can use a manual floor. Students should follow the seat assigned by the invigilator.

## Deployment

The [staging preview](https://bunkmate-pwa-staging.iedc-bootcamp.workers.dev) uses the dedicated staging Worker and D1 database. Set `BUNKMATE_WORKER_NAME` and `BUNKMATE_D1_ID` in the build environment. The default D1 UUID is for local development. Apply the migration to the real database UUID before deploying.

Configure the student API, session key, and campus service bindings listed above as Worker secrets, for example via `cf deploy --secrets-file` using a private local or CI file. Keep the session key stable across deployments in each environment. Saved student sessions expire after 14 days. Signing out clears them from the current browser. KTU passwords are used for the login request and the short-lived KTU session uses an encrypted, HttpOnly cookie. Service-worker caches contain the public app shell and static resources. Attendance snapshots, manual entries, duty leave documents, and profile photos live in IndexedDB.

Build and upload a staging version with:

```sh
bun run build --mode staging
bun run deploy --prebuilt --mode staging --secrets-file path-to-private-secrets.json
```

## Checks

- `bun run build` generates the route tree and bundles the Cloudflare Worker.
- `bun run typecheck` checks the application and Cloudflare configuration.
- `bun test` checks attendance merging, conflict resolution, and projection boundaries.
