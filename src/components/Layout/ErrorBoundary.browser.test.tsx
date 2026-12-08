import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
let shouldThrow: boolean;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  shouldThrow = true;
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  root.unmount();
  host.remove();
  consoleError.mockRestore();
});

function button(name: string): HTMLButtonElement {
  const match = [...host.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name
  );
  if (!match) throw new Error(`No ${name} button`);
  return match;
}

function Fragile() {
  if (shouldThrow) throw new Error("Broken region");
  return <p>Region content</p>;
}

function render(resetKeys?: unknown[]) {
  root.render(
    <ErrorBoundary name="timeline" resetKeys={resetKeys}>
      <Fragile />
    </ErrorBoundary>
  );
}

it("names the failed region and logs the error", async () => {
  render();

  await expect
    .poll(() => host.querySelector("[role=alert]")?.textContent)
    .toContain("The timeline stopped working");
  expect(button("Reload")).toBeTruthy();
  expect(consoleError).toHaveBeenCalledWith(
    "The timeline stopped working",
    expect.objectContaining({ message: "Broken region" }),
    expect.any(String)
  );
});

it("shows the region again after Try again", async () => {
  render();
  await expect.poll(() => host.querySelector("[role=alert]")).toBeTruthy();

  shouldThrow = false;
  button("Try again").click();

  await expect.poll(() => host.textContent).toBe("Region content");
});

it("resets when a reset key changes", async () => {
  render(["slide-1"]);
  await expect.poll(() => host.querySelector("[role=alert]")).toBeTruthy();

  shouldThrow = false;
  render(["slide-2"]);

  await expect.poll(() => host.textContent).toBe("Region content");
});
