WEB_EXT = node_modules/.bin/web-ext
ARTIFACTS = artifacts
XPI = $(ARTIFACTS)/CookieSweep.xpi

.PHONY: build test audit lint run sign clean sbom

build: test
	mkdir -p $(ARTIFACTS)
	cd extension && zip -qX - manifest.json background.js cookie.svg > ../$(XPI).tmp
	mv $(XPI).tmp $(XPI)
	unzip -tq $(XPI)
	node scripts/sbom.js $(XPI)

sbom: build

test:
	node --test tests/*.test.js

audit:
	npm audit --package-lock-only --include=dev --audit-level=low

$(WEB_EXT): package.json package-lock.json
	npm ci --include=dev --ignore-scripts --no-audit --no-fund

lint: $(WEB_EXT)
	$(WEB_EXT) lint --source-dir extension --warnings-as-errors

run: $(WEB_EXT)
	$(WEB_EXT) run --source-dir extension

sign: SHELL := /bin/bash
sign: build lint
	@mkdir -p $(ARTIFACTS)/signed
	@set -e; \
	if [[ -z "$$WEB_EXT_API_KEY" ]]; then \
		IFS= read -rs -p "Mozilla JWT issuer (hidden): " WEB_EXT_API_KEY; echo; \
	fi; \
	if [[ -z "$$WEB_EXT_API_SECRET" ]]; then \
		IFS= read -rs -p "Mozilla JWT secret (hidden): " WEB_EXT_API_SECRET; echo; \
	fi; \
	if [[ -z "$$WEB_EXT_API_KEY" || -z "$$WEB_EXT_API_SECRET" ]]; then \
		echo "Both Mozilla credentials are required." >&2; exit 1; \
	fi; \
	export WEB_EXT_API_KEY WEB_EXT_API_SECRET; \
	$(WEB_EXT) sign --source-dir extension --artifacts-dir $(ARTIFACTS)/signed --channel unlisted --no-config-discovery
	@echo "Check $(ARTIFACTS)/signed/ for the signed XPI."

clean:
	rm -f $(XPI) $(XPI).tmp $(ARTIFACTS)/tooling.cdx.json
