# Cookie Sweep

The toolbar cookie shows the current site’s cookie count. Click it once to clear site data and reload the same tab. Save your work first. There is no confirmation or undo.

**Shared cookies are included.** Clearing `app.example.com` can sign you out of `mail.example.com` if they share an `example.com` login. Cookies set only for the parent or sibling host stay in place.

## Install locally

For Firefox Desktop 142 or newer. Tested with Firefox 162.0.1 on macOS.

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and select [CookieSweep.xpi](artifacts/CookieSweep.xpi). You can also select [manifest.json](extension/manifest.json) directly.
3. If the cookie is hidden, open Extensions and choose **Pin to Toolbar** for Cookie Sweep.
4. Open an HTTP or HTTPS page. The badge counts cookies for this host and shared parent domains in the current container, including other paths, HttpOnly cookies and storage partitions. It excludes cookies specific to sibling sites or embedded third parties.
5. Click once. Cookie Sweep clears storage, counts again and reloads the same tab once, bypassing the HTTP cache. It skips the reload if the URL or container changed. Hover over the icon for details.

* **Green 0** means Firefox returned no matching cookies.
* **Amber** means cookies remain or returned after cleanup. For example, x.com can immediately create new guest cookies on reload. The number can be the same as before. Cookie Sweep does not repeatedly delete them.
* **Red** indicates incomplete cleanup or a permission issue. Hover for details. An exclamation mark means cleanup or counting failed. Check site access in Firefox. Firefox protects some pages, including its settings and extension store. Private windows are disabled.

Firefox removes [temporary installations](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) on restart. The local build is unsigned.

## Keep it after restart

Firefox Release requires [Mozilla signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). The command below sends the extension to Mozilla for unlisted signing. It works for the first submission and later updates. No public listing is created.

1. Use your existing JWT issuer and secret. If you need a pair, sign in to [Mozilla API credentials](https://addons.mozilla.org/developers/addon/api/key/) and generate credentials.
2. Open Terminal in the project folder and run `make sign`. It builds, tests and validates before prompting.
3. Paste the JWT issuer and press Return. Paste the JWT secret and press Return. Both inputs are hidden. The recipe exports them only for the signing process. Keep them out of files, chat and shell history.
4. Once approved, open [artifacts/signed/](artifacts/signed/) and use the signed XPI. If the command times out, check [your submissions](https://addons.mozilla.org/developers/) for the signed download before trying again.
5. Restart Firefox to remove any temporary copy. Open `about:addons`, use the gear menu, choose **Install Add-on From File** and select the signed XPI. Review the permissions and confirm. The original `artifacts/CookieSweep.xpi` remains unsigned.

For updates, increase `version` in `extension/manifest.json`, keep the same Gecko ID and repeat the signing and installation steps. Install the new signed XPI over the existing extension. Version 1.1.0 already includes the version increase for the live badge and automatic reload.

### Optional temporary variables in macOS zsh

If you prefer setting the [Mozilla environment variables](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign) yourself, run this block in the project folder instead of step 2. The parentheses keep the variables inside a temporary shell. The command uploads once.

```zsh
(
  read -rs 'WEB_EXT_API_KEY?JWT issuer: ' || exit 1
  echo
  read -rs 'WEB_EXT_API_SECRET?JWT secret: ' || exit 1
  echo
  export WEB_EXT_API_KEY WEB_EXT_API_SECRET
  make sign
)
```

## What gets cleared

* Firefox removes cookies for the clicked host in the tab's cookie store, including HttpOnly cookies. The extension also removes shared parent domain cookies for that host, including other paths. Matching cookies can span ports and storage partitions in the same container.
* Firefox removes IndexedDB for the host and port in that store. Its filter does not distinguish HTTP from HTTPS on their default ports.
* The top page clears its local storage, its tab's session storage, Cache Storage and service worker registrations where available. Other sites embedded in frames are outside this scope.

The browser HTTP cache, history, saved passwords, permissions and server data remain. Sites can create fresh data on reload. The cookie count alone cannot tell you whether an account is signed in.

## Privacy and permissions

Counting runs locally for active tabs when pages load, tabs change or Firefox reports cookie changes. Deletion and reload run only on click. The extension never logs cookie values, saves browsing history or sends data to an external service. Reloading contacts the site as usual.

* `activeTab` and `scripting` let the click target the current page and clear its storage.
* `browsingData` removes host cookies and IndexedDB with explicit site and container filters.
* `cookies` and host access for HTTP and HTTPS enable the live count before a click and let the extension remove shared cookies. Version 1.1.0 adds HTTP access so the badge also works on ordinary HTTP pages. Firefox may return sibling cookies in a domain query. The code filters them out and uses the clicked host for every removal URL.

## Build and develop

Use Make, Node.js 22 or newer, zip and unzip. Building and testing work offline. Linting, running and signing use npm to load the pinned [Mozilla web extension tool](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/).

* `make` runs the tests and builds `artifacts/CookieSweep.xpi`.
* `make test` runs the tests with simulated Firefox APIs.
* `make lint` validates the extension and treats warnings as errors.
* `make run` starts Firefox with a disposable development profile and reloads changes.
* `make clean` removes local build output and preserves signed releases.
* `make sign` submits an unlisted version to Mozilla as described above.

See [AGENTS.md](AGENTS.md) for the code map, Firefox compatibility checks and release procedure.
