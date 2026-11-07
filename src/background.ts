import { onZenChange, readZen, toggleZen } from "./state";

function renderAction(enabled: boolean): void {
  void chrome.action.setTitle({ title: enabled ? "Zen mode: on" : "Zen mode: off" });
}

chrome.action.onClicked.addListener(() => {
  void toggleZen();
});

onZenChange(renderAction);
void readZen().then(renderAction);
