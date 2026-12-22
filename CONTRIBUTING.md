# Contributing to Cookie Sweep

Keep the extension focused on a single toolbar action. Use [EditorConfig](.editorconfig) for formatting. JavaScript and JSON use two spaces. Makefile recipes use tabs.

## Local checks

Install Make, zip and unzip. Use the Node.js version from [.nvmrc](.nvmrc) and the bundled npm version recorded in [package.json](package.json). Run the following from the repository root.

```sh
make build lint
make run
```

The first command runs tests, packages the extension and checks it with Mozilla's validator. The second opens a disposable Firefox profile. Close it when you finish. No signing credentials are needed.

For changes to cleanup or counting, add a regression test in [tests/sweep.test.js](tests/sweep.test.js). In Firefox, use test data and check the following.

1. Confirm the count includes shared cookies and excludes cookies specific to sibling hosts.
2. Click once. Check storage in Firefox Developer Tools and confirm the same tab reloads once. On a static page, expect zero cookies.
3. Set a new cookie. Confirm the badge updates without deleting it. Check another container and a sibling site for unintended changes.

See [AGENTS.md](AGENTS.md) for additional Firefox compatibility checks.

## Dependency updates

Keep exact versions in `devDependencies` and commit the npm lockfile. Use `npm install --save-dev --save-exact --ignore-scripts` with the package and reviewed version. Keep Node.js and npm pins in sync. Dependabot checks npm and GitHub Actions monthly. Review action updates against the upstream release commit.

Run `make audit build lint` and then `node scripts/validate-sboms.js`. The [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) step needs registry access and checks the full lockfile before CI installs development tools. Validation fetches the schema files from the pinned CycloneDX 1.7.2 release. To use a local copy, pass the path to its `schema` directory as an argument. Commit changes to `sbom.cdx.json` with the source files that caused them. Leave the tooling inventory in `artifacts/`.

### Temporary security overrides

Several dependencies of `web-ext` request older major versions. The [npm overrides](package.json) apply only under the named parent versions. Review them when updating Mozilla tooling.

* `cheerio-select@2.1.0` uses `css-what@8.1.0` for [selector handling](https://github.com/advisories/GHSA-4x64-245j-54h4) and [parser](https://github.com/advisories/GHSA-2xp8-p559-r942) and [serializer](https://github.com/advisories/GHSA-9j36-46c5-8qff) fixes.
* `multimatch@8.0.0` uses `minimatch@11.0.20` for [glob handling](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4) fixes. ESLint keeps its own version.
* `cheerio@1.2.0` uses `parse5@8.1.1` to fix a [denial of service when parsing malformed HTML](https://github.com/advisories/GHSA-wp8c-jm64-5g84).

Remove each override once the upstream dependency accepts a patched version. Regenerate the lockfile, check `npm ls css-what minimatch parse5` and repeat the audit, lint and packaging checks.

## Pull requests

Explain the change, how you tested it and any effect on permissions or deletion scope. Keep generated files, signing credentials and personal browsing data out of commits. Use [private reporting](SECURITY.md) for security issues.

## Signing

Signing uploads code to Mozilla. Only sign a reviewed checkout you control. The original extension ID belongs to the project. For an independently distributed fork, use a new Gecko ID before the first submission. Keep that ID stable for updates.

1. Increase `version` in [extension/manifest.json](extension/manifest.json) for each release. Run `npm version <version> --no-git-tag-version --ignore-scripts` with the same version to update the npm metadata. Rebuild and review the SBOM before signing.
2. Sign in to [Mozilla API credentials](https://addons.mozilla.org/developers/addon/api/key/) and use your existing JWT issuer and secret or generate a pair.
3. Run `make sign`. Paste the issuer and secret at the hidden prompts. The command submits an unlisted build. It also accepts `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` from the environment.
4. Look in `artifacts/signed/` after approval. If the command times out, check [your submissions](https://addons.mozilla.org/developers/) before trying again.
5. Install the signed XPI through `about:addons`. Check the version and permissions. Include the [MIT license](LICENSE) when distributing copies.

### Optional temporary credentials on macOS

In zsh you can use this block in place of step 3. It submits once. The variables disappear when the subshell exits.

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
