(() => {
  const api = globalThis.browser ?? globalThis.chrome;

  function openWorkspaceForAction(tab) {
    if (api.sidebarAction?.open) return api.sidebarAction.open();
    if (api.sidePanel?.open) return api.sidePanel.open({ windowId: tab.windowId });
    return Promise.reject(new Error("No privileged workspace API is available"));
  }

  function openWorkspaceForCommand() {
    if (api.sidebarAction?.open) return api.sidebarAction.open();
    if (api.sidePanel?.open) {
      return api.sidePanel.open({ windowId: api.windows.WINDOW_ID_CURRENT });
    }
    return Promise.reject(new Error("No privileged workspace API is available"));
  }

  async function queryActiveTab() {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    return tabs[0] ?? null;
  }

  async function restrictStorage() {
    for (const area of [api.storage.local, api.storage.session]) {
      if (area?.setAccessLevel) await area.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    }
  }

  globalThis.AutoFillPageBrowser = Object.freeze({
    api,
    openWorkspaceForAction,
    openWorkspaceForCommand,
    queryActiveTab,
    restrictStorage,
  });
})();
