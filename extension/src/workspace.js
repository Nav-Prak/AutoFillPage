(() => {
  const api = globalThis.AutoFillPageBrowser.api;
  const stateKey = "gate003State";
  const status = document.querySelector("#status");
  const invocation = document.querySelector("#invocation");
  const boundTab = document.querySelector("#bound-tab");
  const documentValue = document.querySelector("#document");
  const newScan = document.querySelector("#new-scan");
  const guidance = document.querySelector("#guidance");

  function render(state) {
    const exists = Boolean(state);
    const canScan = exists && state.canNewScan === true;
    status.textContent = exists ? state.lastOutcome : "Waiting for a portable invocation.";
    invocation.textContent = state?.invocationSource ?? "None";
    boundTab.textContent = state?.boundTabId == null ? "None" : String(state.boundTabId);
    documentValue.textContent = state?.documentTitle ?? "None";
    newScan.disabled = !canScan;
    guidance.textContent = canScan
      ? "This workspace remains bound to its originating tab."
      : "Use the toolbar action or registered shortcut on the active tab before scanning.";
  }

  api.storage.session.get(stateKey).then(values => render(values[stateKey]));
  api.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "session" && changes[stateKey]) render(changes[stateKey].newValue);
  });
  newScan.addEventListener("click", async () => {
    const response = await api.runtime.sendMessage({ type: "gate003.newScan" });
    if (response?.state) render(response.state);
  });
})();
