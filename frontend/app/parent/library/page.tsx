"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { LibraryView } from "@/components/library-view";

export default function ParentLibraryPage() {
  return (
    <WorkspaceShell role="parent">
      <LibraryView role="parent" />
    </WorkspaceShell>
  );
}
