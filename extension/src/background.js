if (!globalThis.AutoFillPageBrowser && typeof importScripts === "function") {
  importScripts("compat.js");
}

(() => {
  const compat = globalThis.AutoFillPageBrowser;
  const api = compat.api;
  const stateKey = "gate003State";

  function invocationId() {
    return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function readState() {
    return (await api.storage.session.get(stateKey))[stateKey] ?? null;
  }

  async function writeState(state) {
    await api.storage.session.set({ [stateKey]: state });
    return state;
  }

  function pageProbe(id, source) {
    const previous = globalThis.__AUTOFILLPAGE_GATE003__;
    const marker = {
      invocationId: id,
      source,
      injectionCount: (previous?.injectionCount ?? 0) + 1,
      href: location.href,
    };
    Object.defineProperty(globalThis, "__AUTOFILLPAGE_GATE003__", {
      value: marker,
      configurable: true,
      writable: true,
    });
    document.documentElement.dataset.autofillPageGate003 = JSON.stringify(marker);
    return { href: location.href, title: document.title, marker };
  }

  async function performScan(tab, source) {
    if (!Number.isInteger(tab?.id)) throw new Error("A target tab is required");
    const id = invocationId();
    try {
      const [injection] = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: pageProbe,
        args: [id, source],
      });
      const previous = await readState();
      return writeState({
        gateId: "GATE-003",
        boundTabId: tab.id,
        boundWindowId: tab.windowId,
        canNewScan: true,
        invocationId: id,
        invocationSource: source,
        documentUrl: injection.result.href,
        documentTitle: injection.result.title,
        injectionCount: injection.result.marker.injectionCount,
        blockedAttempts: previous?.blockedAttempts ?? 0,
        lastOutcome: "injected",
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      await writeState({
        gateId: "GATE-003",
        boundTabId: tab.id,
        boundWindowId: tab.windowId,
        canNewScan: false,
        invocationId: id,
        invocationSource: source,
        blockedAttempts: (await readState())?.blockedAttempts ?? 0,
        lastOutcome: "injection-failed",
        error: String(error?.message ?? error),
        updatedAt: new Date().toISOString(),
      });
      throw error;
    }
  }

  function beginActionInvocation(tab) {
    const opening = Promise.resolve(compat.openWorkspaceForAction(tab))
      .then(() => ({ workspaceOpenOutcome: "opened" }))
      .catch(error => ({
        workspaceOpenOutcome: "failed",
        workspaceOpenError: String(error?.message ?? error),
      }));
    void performScan(tab, "toolbar-action").then(async scanState => {
      const workspace = await opening;
      const current = await readState();
      if (current?.invocationId === scanState.invocationId) {
        await writeState({ ...current, ...workspace, updatedAt: new Date().toISOString() });
      }
    }).catch(() => undefined);
  }

  api.action.onClicked.addListener(beginActionInvocation);

  api.tabs.onActivated.addListener(async ({ tabId }) => {
    const state = await readState();
    if (!state) return;
    await writeState({
      ...state,
      canNewScan: state.boundTabId === tabId,
      activeTabId: tabId,
      updatedAt: new Date().toISOString(),
    });
  });

  async function attemptNewScan() {
    const [state, tab] = await Promise.all([readState(), compat.queryActiveTab()]);
    if (!state || !tab || state.boundTabId !== tab.id) {
      const blocked = await writeState({
        ...state,
        canNewScan: false,
        activeTabId: tab?.id ?? null,
        blockedAttempts: (state?.blockedAttempts ?? 0) + 1,
        lastOutcome: "blocked-unbound-tab",
        updatedAt: new Date().toISOString(),
      });
      return { ok: false, state: blocked };
    }
    return { ok: true, state: await performScan(tab, "workspace-rescan") };
  }

  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "gate003.newScan") return false;
    void attemptNewScan().then(sendResponse).catch(error => sendResponse({ ok: false, error: String(error?.message ?? error) }));
    return true;
  });

  globalThis.AutoFillPageGate003 = Object.freeze({ attemptNewScan, readState });

  void compat.restrictStorage().catch(() => undefined);
  void compat.queryActiveTab().then(async tab => {
    const state = await readState();
    if (state && tab) await writeState({ ...state, activeTabId: tab.id, canNewScan: state.boundTabId === tab.id });
  });
})();
