# Cookie Sweep

<img src="extension/cookie.svg" width="48" height="48" alt="Cookie Sweep toolbar icon" align="right">

Cookie Sweep shows how many cookies belong to the site in your active Firefox tab. Click the cookie to clear site data and reload that tab once. No popup, account or runtime dependencies.

**Save your work first.** There is no undo. Clearing `app.example.com` also removes shared cookies from `example.com`. This can sign you out of other sites that use the same login.

## Try it in Firefox

Use Firefox Desktop 142 or newer. Tested on macOS with Firefox 162.0.1.

1. Download the source from GitHub and extract it, or clone this repository.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Choose **Load Temporary Add-on** and select [extension/manifest.json](extension/manifest.json) from the local folder.
4. Open an HTTP or HTTPS page. If the cookie is hidden, open Extensions and choose **Pin to Toolbar** for Cookie Sweep.

Firefox removes [temporary installations](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. The extension acts on real cookies in the profile where you load it. For an isolated test, use `make run` instead.

## Read the badge

| Badge | Meaning |
| --- | --- |
| Number | Matching cookies in this tab’s container, including shared cookies and other paths. |
| Green 0 | Firefox found no matching cookies. |
| Amber number | Cookies remain or the page created new ones after cleanup. |
| Red number or `!` | Some storage was unavailable, or counting or cleanup failed. Hover for details and check site access. |

A site can set new guest cookies on reload. The same count can appear again even after a successful cleanup. Cookie Sweep only deletes data when you click.

## What gets cleared

* **Cookies** for the selected host and shared parent domains, including HttpOnly cookies and matching storage partitions. Cookies specific to a sibling or parent host stay in place.
* **IndexedDB** for the host and port in the selected container. Firefox can match both HTTP and HTTPS on their default ports.
* **Page storage** for the top page, including local storage, the tab's session storage, Cache Storage and service worker registrations where available.

The reload bypasses the HTTP cache. Browser history, saved passwords, permissions, the general HTTP cache and server data remain. Firefox protects some pages, including its settings and extension store. Private windows are disabled.

## Privacy and permissions

The extension counts cookies locally for active tabs when pages load, tabs change or Firefox reports cookie changes. It never logs cookie values, stores browsing history or sends data to an external service. Reloading contacts the site as usual.

* `cookies` and access to HTTP and HTTPS sites enable the live count before a click and removal of shared cookies. Firefox can return sibling cookies in a query. Cookie Sweep filters them out.
* `activeTab` and `scripting` let the click target the current page and clear its storage.
* `browsingData` removes host cookies and IndexedDB with explicit site and container filters.

## Build and install

Use Make, zip, unzip and Node.js 24.22.3 with npm 11.19.1. With nvm, run `nvm install` from the repository root to use [.nvmrc](.nvmrc). Building and testing work offline. Linting, running and signing install the [locked development tools](package-lock.json) with `npm ci` when needed.

| Command | Result |
| --- | --- |
| `make` | Runs tests and builds the unsigned `artifacts/CookieSweep.xpi`. |
| `make sbom` | Rebuilds the extension and both software inventories. |
| `make test` | Runs the tests with simulated Firefox APIs. |
| `make audit` | Checks the lockfile against the npm registry, including development tools. CI fails on low severity findings or higher. |
| `make lint` | Validates the extension and treats warnings as errors. |
| `make run` | Starts a disposable Firefox profile and reloads source changes. |
| `make clean` | Removes the unsigned build and preserves signed versions. |
| `make sign` | Submits an unlisted version to Mozilla. See [signing instructions](CONTRIBUTING.md#signing). |

To keep the extension after restart, Firefox Release requires a [Mozilla signature](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). In `about:addons`, open the gear menu, choose **Install Add-on From File** and select a signed XPI from a source you trust. Builds are excluded from Git.

## Software bill of materials

Each build generates two [CycloneDX 1.7](https://cyclonedx.org/docs/1.7/json/) inventories.

* [Extension SBOM](sbom.cdx.json) lists the files in the unsigned XPI and their SHA256 hashes. The extension has no runtime dependencies.
* `artifacts/tooling.cdx.json` lists the npm development dependency graph from the lockfile, including exact versions, integrity hashes and available licenses. It also records Node.js and npm versions.

GitHub Actions validates both inventories and saves them in the `cookie-sweep-sboms` workflow artifact. Neither file ships in Firefox.

## Contribute

See the [contribution guide](CONTRIBUTING.md), [security reporting instructions](SECURITY.md) and [maintenance notes](AGENTS.md).

Released under the [MIT License](LICENSE).
