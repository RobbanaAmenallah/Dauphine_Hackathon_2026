"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { LibraryView } from "@/components/library-view";

export default function TeacherResourcesPage() {
  return (
    <WorkspaceShell role="teacher">
      <LibraryView role="teacher" />
    </WorkspaceShell>
  );
}
