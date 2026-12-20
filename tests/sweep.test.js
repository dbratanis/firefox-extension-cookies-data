const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const source = readFileSync("extension/background.js", "utf8");
const tab = {
  id: 8, active: true,
  url: "https://app.example.co.uk:8443/account",
  cookieStoreId: "firefox-container-2",
};

// Run the real listener and injected function against Firefox API doubles.
function setup() {
  const calls = [];
  const record = (name, ...args) => calls.push(structuredClone([name, ...args]));
  const events = {};
  const event = name => ({ addListener(fn) { events[name] = fn; } });
  const badge = {};
  const browser = {
    action: {
      onClicked: event("click"),
      setBadgeBackgroundColor: async ({ color }) => { badge.color = color; },
      setTitle: async ({ title }) => { badge.title = title; },
      setBadgeText: async ({ tabId, text }) => { badge.text = text; record("badge", tabId, text); },
    },
    tabs: {
      get: async () => tab,
      query: async () => [],
      reload: async (...args) => record("reload", ...args),
      onUpdated: event("updated"), onActivated: event("activated"), onRemoved: event("removed"),
    },
    permissions: { contains: async () => true },
    scripting: {
      async executeScript({ target, func, args }) {
        record("frame", target);
        return [{ result: await func(...args) }];
      },
    },
    browsingData: { remove: async (...args) => record("data", ...args) },
    cookies: {
      onChanged: event("changed"),
      getAll: async () => [],
      remove: async details => { record("cookie", details); return details; },
    },
  };
  const page = {
    location: new URL(tab.url),
    navigator: { serviceWorker: { getRegistrations: async () => [
      { unregister: async () => record("worker") },
    ] } },
    caches: { keys: async () => ["offline"], delete: async key => record("cache", key) },
    localStorage: { clear: () => record("local") },
    sessionStorage: { clear: () => record("session") },
  };
  vm.runInNewContext(source, {
    browser, URL, window: page, ...page, setTimeout(fn) { events.flush = fn; return 1; },
  });
  return { browser, page, events, calls, badge };
}

test("clears the clicked site and verifies zero before one reload", async () => {
  const { events, calls, badge } = setup();
  await events.click(tab);
  const cookieStoreId = tab.cookieStoreId;
  assert.deepEqual(calls.filter(([kind]) => kind === "data"), [
    ["data", { hostnames: ["app.example.co.uk:8443"], cookieStoreId }, { indexedDB: true }],
    ["data", { hostnames: ["app.example.co.uk"], cookieStoreId }, { cookies: true }],
  ]);
  assert.deepEqual(calls.find(([kind]) => kind === "frame"), ["frame", { tabId: 8 }]);
  for (const storage of ["worker", "cache", "local", "session"]) {
    assert.ok(calls.some(([kind]) => kind === storage));
  }
  assert.deepEqual(calls.slice(-3), [
    ["badge", 8, "0"], ["reload", 8, { bypassCache: true }], ["badge", 8, "0"],
  ]);
  assert.equal(badge.text, "0");
});

test("counts all matching paths and partitions but excludes siblings and parent host only cookies", async () => {
  const { browser, events, calls, badge } = setup();
  const partitionKey = { topLevelSite: "https://example.co.uk" };
  browser.cookies.getAll = async options => {
    assert.equal(options.storeId, tab.cookieStoreId);
    assert.equal(options.firstPartyDomain, null);
    assert.deepEqual(Object.keys(options.partitionKey), []);
    if (options.domain === "app.example.co.uk") return [
      { domain: "app.example.co.uk", hostOnly: true },
      { domain: ".app.example.co.uk", hostOnly: false, path: "/other" },
    ];
    if (options.domain !== "example.co.uk") return [];
    return [
      { domain: ".example.co.uk", hostOnly: false, name: "shared", path: "//other.test/",
        partitionKey, firstPartyDomain: "" },
      { domain: "example.co.uk", hostOnly: true },
      { domain: ".sibling.example.co.uk", hostOnly: false },
      { domain: "app.example.co.uk", hostOnly: true },
    ];
  };
  await events.activated({ tabId: tab.id });
  assert.equal(badge.text, "3");
  await events.click(tab);
  assert.deepEqual(calls.filter(([kind]) => kind === "cookie"), [
    ["cookie", { name: "shared", storeId: tab.cookieStoreId, firstPartyDomain: "",
      partitionKey, url: "https://app.example.co.uk//other.test/" }],
  ]);
  assert.equal(badge.text, "3");
  assert.ok(!calls.some(([, , text]) => text === "0"));
});

test("shows fresh cookies after reload and updates without a second click", async () => {
  const { browser, events, badge, calls } = setup();
  let count = 0;
  browser.cookies.getAll = async ({ domain }) => domain === "app.example.co.uk" ?
    Array(count).fill({ domain, hostOnly: true }) : [];
  browser.tabs.reload = async () => { count = 2; };
  await events.click(tab);
  assert.ok(calls.some(([, , text]) => text === "0"));
  assert.equal(badge.text, "2");
  assert.match(badge.title, /returned/);
  browser.tabs.query = async () => [tab];
  count = 1;
  events.changed();
  await events.flush();
  assert.equal(badge.text, "1");
  browser.tabs.get = async () => ({ ...tab, url: "https://other.test" });
  await events.updated(tab.id, { status: "complete" }, tab);
  assert.equal(badge.text, "0");
  assert.doesNotMatch(badge.title, /returned/);
});

test("unsupported tabs and missing stores never trigger cleanup or reload", async () => {
  for (const change of [{ url: "about:config" }, { url: "file:///test" },
    { url: undefined }, { incognito: true }, { cookieStoreId: undefined }]) {
    const { events, calls, badge } = setup();
    await events.click({ ...tab, ...change });
    assert.equal(badge.text, "!");
    assert.ok(calls.every(([kind]) => kind === "badge"));
  }
});

test("origin changes cancel cleanup before host deletion", async () => {
  const { events, calls, badge } = setup();
  await events.click({ ...tab, url: "https://other.test/" });
  assert.equal(badge.text, "!");
  assert.ok(calls.every(([kind]) => ["frame", "badge"].includes(kind)));
});

test("navigation during cleanup prevents reloading the new page", async () => {
  const { browser, events, calls } = setup();
  browser.tabs.get = async () => ({ ...tab, url: "https://other.test/" });
  await events.click(tab);
  assert.ok(!calls.some(([kind]) => kind === "reload"));
});

test("revoked access stops cleanup before page changes", async () => {
  const { browser, events, calls, badge } = setup();
  browser.permissions.contains = async () => false;
  await events.click(tab);
  assert.equal(badge.text, "!");
  assert.ok(calls.every(([kind]) => kind === "badge"));
});

test("a failed removal never retries without a filter", async () => {
  const { browser, events, badge } = setup();
  let attempts = 0;
  browser.browsingData.remove = async () => { attempts++; throw new Error(); };
  await events.click(tab);
  assert.equal(attempts, 1);
  assert.equal(badge.text, "!");
});

test("unavailable cache storage still allows cookie removal and reports the limitation", async () => {
  const { page, events, calls, badge } = setup();
  page.caches.keys = async () => { throw new Error(); };
  await events.click(tab);
  assert.ok(calls.some(([kind, , types]) => kind === "data" && types.cookies));
  assert.match(badge.title, /unavailable/);
});
