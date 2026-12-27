import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { toast, Toaster } from "@mariusc23/react/toast";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { useGalleryStore } from "@/store/useGalleryStore";

import { useEditorShortcuts } from "./useEditorShortcuts";

let container: HTMLElement;
let root: Root;

function Editor() {
  useEditorShortcuts();
  return (
    <>
      <Select items={[{ label: "One", value: "one" }]}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
      <Toaster />
    </>
  );
}

function selectedCount(): number {
  return useGalleryStore.getState().selectedSlideIds.size;
}

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  root.render(<Editor />);
  await expect
    .poll(() => container.querySelector('[role="combobox"]'))
    .not.toBeNull();
  useGalleryStore.setState({ selectedSlideIds: new Set(["slide"]) });
});

afterEach(() => {
  toast.close();
  root.unmount();
  container.remove();
});

it("keeps the selection when Escape closes a select, then clears it", async () => {
  await userEvent.click(container.querySelector('[role="combobox"]')!);
  await expect
    .poll(() => document.querySelector('[role="listbox"][data-open]'))
    .not.toBeNull();

  await userEvent.keyboard("{Escape}");
  await expect
    .poll(() => document.querySelector('[role="listbox"][data-open]'))
    .toBeNull();
  expect(selectedCount()).toBe(1);

  await userEvent.keyboard("{Escape}");
  expect(selectedCount()).toBe(0);
});

it("takes shortcuts while a toast shows", async () => {
  toast.add({ timeout: 0, title: "Saved" });
  await expect
    .poll(() => document.querySelector('[data-slot="toast"]'))
    .not.toBeNull();

  await userEvent.keyboard("{Escape}");
  expect(selectedCount()).toBe(0);
});
