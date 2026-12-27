import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import { Kbd } from "@mariusc23/react/kbd";

import { SHORTCUT_GROUPS, useShortcutsDialog } from "@/app/shortcutList";

export function ShortcutsDialog() {
  const open = useShortcutsDialog((state) => state.open);
  return (
    <Dialog
      onOpenChange={(next) => useShortcutsDialog.setState({ open: next })}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
              <dl className="divide-y rounded-lg border text-sm">
                {group.shortcuts.map(([keys, action]) => (
                  <div
                    className="flex items-center justify-between gap-3 px-3 py-1.5"
                    key={action}
                  >
                    <dt className="text-muted-foreground">{action}</dt>
                    <dd>
                      <Kbd className="whitespace-pre">{keys}</Kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
