# Cookie Sweep maintenance

Keep one toolbar action with a live cookie count, no popup and no persistent extension state. A click clears the site and reloads the same tab once. Never reload a different URL or container. Ask before changing the scope of deletion. Use MCP and current Mozilla documentation to verify API assumptions. Avoid emoji and hyphens in prose.

## Files

* `extension/manifest.json` declares Manifest V3, identity, permissions and the desktop version floor. Keep the Gecko ID stable across upgrades.
* `extension/background.js` registers the click listener at startup. Firefox serializes `clearPage` into the top frame, so it must have no closure dependencies. The background script handles privileged operations and badge feedback. Keep [cookie change events](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/onChanged) and tab events read only. Count from Firefox after cleanup and after [reload](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/reload). Never force the badge to zero.
* `extension/cookie.svg` is the scalable toolbar and manager icon.
* `tests/sweep.test.js` runs the actual listener with Node's test runner. These tests cannot prove Firefox permission behavior.
* `Makefile` packages an explicit list of files at archive root. Keep it aligned with the contents of `extension/`, which Mozilla's signing tool packages separately. The unsigned build lives in `artifacts/` and Mozilla downloads go in `artifacts/signed/`. Never edit generated output.
* `scripts/sbom.js` regenerates the tracked extension inventory and local tooling inventory during builds. Validate with `node scripts/validate-sboms.js`. Keep both inventories outside the XPI.

## Safety rules

1. Restrict cleanup to the clicked HTTP or HTTPS tab. Stop on missing store, missing permission, script failure or origin change. Never retry a failed call with broader filters.
2. Keep the tab's store ID on every deletion. Firefox matches cookies by raw host and IndexedDB by host with port. Recheck both on upgrades. Only request data types covered by [RemovalOptions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/browsingData/RemovalOptions). Avoid general cache, history and password deletion.
3. Use [page injection](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript) for Cache Storage and service workers to preserve origin and container scope. Keep page code inside the default isolated world.
4. [Cookie queries](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/getAll) may return descendants. Never infer the registrable domain from the last two labels. Accept only shared cookies on actual ancestor domains. Preserve partition and first party attributes. Keep the original host when constructing [removal URLs](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/remove). Never send, log or persist cookie data.
5. Keep the [data collection declaration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) accurate. The packaged code has no runtime dependencies.

## Firefox upgrades

1. Check Mozilla's [Firefox release notes](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases), [action](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/action), [cookie permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies) and removal filters. Review pins in `.nvmrc`, `package.json`, the lockfile and CI. Avoid a maximum Firefox version.
2. Run `make build lint`. Inspect `unzip -l artifacts/CookieSweep.xpi`. The current package contains the manifest, background script and icon only.
3. In a disposable profile, test a normal page, a nonstandard port, a container, localhost and a protected page. Seed exact and shared cookies, a nested path, local and session storage, IndexedDB, Cache Storage and a worker. Use Firefox Developer Tools to check before and after the click. Expect a verified count and one reload. On a static page, expect zero. Set a new cookie and verify that the count changes and the tooltip flags its return. A protected page must stay untouched.
4. Confirm another container, a sibling host and a parent host keep their own cookies and storage. Confirm the shared cookie disappears and switching tabs restores each count. Test the oldest supported Firefox and the target release when available.
5. Bump `version` in the manifest, package.json and lockfile before a release. Rebuild, validate and record the versions actually tested in README.md. Only run `make sign` when explicitly authorized to upload. Never put signing credentials in project files or chat.
