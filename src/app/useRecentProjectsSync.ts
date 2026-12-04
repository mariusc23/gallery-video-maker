import { useEffect } from "react";

import { refreshRecentProjects } from "@/project/recentProjects";

export function useRecentProjectsSync(): void {
  useEffect(() => {
    void refreshRecentProjects();
    const onFocus = () => void refreshRecentProjects();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
}
