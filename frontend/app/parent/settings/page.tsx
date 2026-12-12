"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { SettingsView } from "@/components/settings-view";

export default function ParentSettingsPage() {
  return (
    <WorkspaceShell role="parent">
      <SettingsView role="parent" />
    </WorkspaceShell>
  );
}
