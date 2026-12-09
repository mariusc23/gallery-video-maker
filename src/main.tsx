import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App.tsx";
import "./index.css";
import { startColorScheme } from "./app/colorScheme";
import { pruneExportScratch } from "./export/fileStream";

startColorScheme();
// Exports keep their scratch files for the download. Old ones are removed
// here too, so that they do not use storage until the next export.
pruneExportScratch().catch(() => {});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
