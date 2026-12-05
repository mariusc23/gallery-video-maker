const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.platform);

export const MOD_KEY = IS_APPLE ? "⌘" : "Ctrl+";
export const SHIFT_KEY = IS_APPLE ? "⇧" : "Shift+";
export const ALT_KEY = IS_APPLE ? "⌥" : "Alt+";

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "radio",
  "range",
  "reset",
  "submit",
]);

export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) {
    return true;
  }
  return (
    target instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(target.type)
  );
}
