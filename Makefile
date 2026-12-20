WEB_EXT = npx --yes web-ext@10.10.0
ARTIFACTS = artifacts
XPI = $(ARTIFACTS)/CookieSweep.xpi

.PHONY: build test lint run sign clean

build: test
	mkdir -p $(ARTIFACTS)
	cd extension && zip -qX ../$(XPI).tmp manifest.json background.js cookie.svg
	mv $(XPI).tmp $(XPI)
	unzip -tq $(XPI)

test:
	node --test tests/*.test.js

lint:
	$(WEB_EXT) lint --source-dir extension --warnings-as-errors

run:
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
	rm -f $(XPI) $(XPI).tmp
