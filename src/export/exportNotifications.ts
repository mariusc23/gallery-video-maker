let badgeClearerInstalled = false;

export function notifyExportFinished({
  body,
  succeeded,
}: {
  body: string;
  succeeded: boolean;
}): void {
  if (document.hasFocus()) return;

  void navigator.setAppBadge?.().catch(() => {});
  installBadgeClearer();

  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }
  const notification = new Notification(
    succeeded ? "Export complete" : "Export failed",
    { body, icon: "/pwa-192x192.png" }
  );
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
}

export async function requestExportNotifications(): Promise<void> {
  if (!("Notification" in window) || Notification.permission !== "default") {
    return;
  }
  await Notification.requestPermission().catch(() => {});
}

function installBadgeClearer(): void {
  if (badgeClearerInstalled) return;
  badgeClearerInstalled = true;
  window.addEventListener("focus", () => {
    void navigator.clearAppBadge?.().catch(() => {});
  });
}
