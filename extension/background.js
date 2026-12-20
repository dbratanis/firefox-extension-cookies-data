"use strict";

// Firefox runs this in the top frame, without the background scope.
async function clearPage(origin) {
  if (location.origin !== origin) return false;

  // A blocked storage API must not prevent the other operations.
  const results = await Promise.allSettled([
    (async () => {
      if (!navigator.serviceWorker) return;
      const workers = await navigator.serviceWorker.getRegistrations();
      await Promise.all(workers.map(worker => worker.unregister()));
    })(),
    (async () => {
      if (!window.caches) return;
      const names = await caches.keys();
      await Promise.all(names.map(name => caches.delete(name)));
    })(),
    (async () => localStorage.clear())(),
    (async () => sessionStorage.clear())(),
  ]);
  return results.every(result => result.status === "fulfilled") ? "done" : "partial";
}

function site(tab) {
  if (tab.incognito || !tab.cookieStoreId || !tab.url) return null;
  const url = new URL(tab.url);
  return ["http:", "https:"].includes(url.protocol) && url.hostname ? url : null;
}

async function checkAccess(url) {
  const origins = ["https://" + url.hostname + "/*"];
  if (!await browser.permissions.contains({ origins })) throw new Error("Missing cookie access");
}

// Use identical domain, store and partition filters for the badge and cleanup.
// Firefox also returns descendants. Never include a sibling or a parent host only cookie.
async function siteCookies(hostname, storeId, sharedOnly = false) {
  const matches = [];
  const labels = hostname.split(".");
  const isIP = hostname.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
  const levels = isIP ? 1 : Math.max(1, labels.length - 1);
  for (let i = sharedOnly ? 1 : 0; i < levels; i++) {
    const domain = labels.slice(i).join(".");
    const cookies = await browser.cookies.getAll({
      domain, storeId, firstPartyDomain: null, partitionKey: {},
    });
    for (const cookie of cookies) {
      if (cookie.domain.replace(/^\./, "") === domain && (!i || !cookie.hostOnly)) {
        matches.push(cookie);
      }
    }
  }
  return matches;
}

async function clean(tab, url) {
  await checkAccess(url);
  const [frame] = await browser.scripting.executeScript({
    target: { tabId: tab.id }, func: clearPage, args: [url.origin],
  });
  if (!["done", "partial"].includes(frame?.result)) throw new Error("Page unavailable");

  // Firefox matches IndexedDB by host with port and cookies by raw host.
  const cookieStoreId = tab.cookieStoreId;
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  await browser.browsingData.remove(
    { hostnames: [url.host], cookieStoreId }, { indexedDB: true }
  );
  await browser.browsingData.remove(
    { hostnames: [hostname], cookieStoreId }, { cookies: true }
  );
  for (const cookie of await siteCookies(url.hostname, cookieStoreId, true)) {
    // Assign the path separately so even a path starting with // stays local.
    const target = new URL("https://" + url.hostname);
    target.pathname = cookie.path;
    await browser.cookies.remove({
      url: target.href, name: cookie.name, storeId: cookieStoreId,
      firstPartyDomain: cookie.firstPartyDomain, partitionKey: cookie.partitionKey,
    });
  }
  return frame.result;
}

const busy = new Set();
const lastSweep = new Map();
const pending = new Map();

async function badge(tabId, text, title, color = "#334155") {
  await Promise.all([
    browser.action.setBadgeBackgroundColor({ tabId, color }),
    browser.action.setTitle({ tabId, title }),
    browser.action.setBadgeText({ tabId, text }),
  ]).catch(() => {}); // The tab may have closed.
}

function showCount(tabId, count) {
  const sweep = lastSweep.get(tabId);
  let title = count + (count === 1 ? " cookie. " : " cookies. ");
  let color = count ? "#334155" : "#09734B";
  if (sweep?.partial) {
    title += "Some page storage was unavailable. ";
    color = "#AD3900";
  }
  if (sweep && count) {
    title += sweep.empty ? "Cookies returned after cleanup. " : "Cookies present after cleanup. ";
    color = "#AD5000";
  }
  return badge(tabId, String(count), title + "Click to clear site data and reload.", color);
}

async function refresh(tabId) {
  if (busy.has(tabId)) return;
  const token = {};
  pending.set(tabId, token);
  try {
    const tab = await browser.tabs.get(tabId);
    if (pending.get(tabId) !== token) return;
    const url = site(tab);
    if (lastSweep.get(tabId)?.origin !== url?.origin) lastSweep.delete(tabId);
    if (!url) return badge(tabId, "", null);
    await checkAccess(url);
    const cookies = await siteCookies(url.hostname, tab.cookieStoreId);
    if (pending.get(tabId) === token) await showCount(tabId, cookies.length);
  } catch {
    if (pending.get(tabId) === token) await badge(tabId, "!", "Check Cookie Sweep site access.", "#AD3900");
  } finally {
    if (pending.get(tabId) === token) pending.delete(tabId);
  }
}

browser.action.onClicked.addListener(async (tab, info) => {
  const tabId = tab.id;
  if (info?.button > 0 || busy.has(tabId)) return;
  busy.add(tabId);
  pending.delete(tabId);
  lastSweep.delete(tabId);
  try {
    const url = site(tab);
    if (!url) throw new Error("Unsupported tab");
    await badge(tabId, "...", "Clearing site data");
    const result = await clean(tab, url);
    const cookies = await siteCookies(url.hostname, tab.cookieStoreId);
    const current = await browser.tabs.get(tabId);
    if (current.url === tab.url && current.cookieStoreId === tab.cookieStoreId) {
      lastSweep.set(tabId, { origin: url.origin, empty: !cookies.length, partial: result === "partial" });
      await showCount(tabId, cookies.length);
      await browser.tabs.reload(tabId, { bypassCache: true });
    }
  } catch {
    await badge(tabId, "!", "Cleanup incomplete. Check site access or try a regular web page.", "#AD3900");
    return;
  } finally {
    busy.delete(tabId);
  }
  await refresh(tabId);
});

async function refreshActive() {
  const tabs = await browser.tabs.query({ active: true });
  await Promise.all(tabs.map(tab => refresh(tab.id)));
}

browser.tabs.onActivated.addListener(({ tabId }) => refresh(tabId));
browser.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (tab.active && (change.url || change.status)) return refresh(tabId);
});
browser.tabs.onRemoved.addListener(tabId => {
  pending.delete(tabId);
  lastSweep.delete(tabId);
});

// Coalesce batches of cookie writes without retaining cookie names or values.
let timer;
browser.cookies.onChanged.addListener(() => {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    return refreshActive();
  }, 150);
});
refreshActive();
