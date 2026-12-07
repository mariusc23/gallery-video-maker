import { SHORTCUT_GROUPS, useShortcutsDialog } from "@/app/shortcutList";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ShortcutsDialog() {
  const open = useShortcutsDialog((state) => state.open);
  return (
    <Dialog
      onOpenChange={(next) => useShortcutsDialog.setState({ open: next })}
      open={open}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="text-muted-foreground mb-1 text-[11px] font-semibold tracking-wider uppercase">
                {group.title}
              </h3>
              <dl className="divide-y rounded-lg border text-sm">
                {group.shortcuts.map(([keys, action]) => (
                  <div
                    className="flex items-center justify-between gap-3 px-3 py-1.5"
                    key={action}
                  >
                    <dt className="text-muted-foreground">{action}</dt>
                    <dd>
                      <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-xs whitespace-pre">
                        {keys}
                      </kbd>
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
