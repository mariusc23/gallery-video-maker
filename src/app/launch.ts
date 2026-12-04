export type LaunchAction = "file" | "new" | "open" | null;

const ACTIONS = new Set(["file", "new", "open"]);

export const launchAction: LaunchAction = readAndClearLaunchAction();

function readAndClearLaunchAction(): LaunchAction {
  const params = new URLSearchParams(window.location.search);
  const action = params.get("launch");
  if (!action || !ACTIONS.has(action)) return null;
  window.history.replaceState(null, "", window.location.pathname);
  return action as LaunchAction;
}
