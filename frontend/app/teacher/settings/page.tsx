"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { SettingsView } from "@/components/settings-view";

export default function TeacherSettingsPage() {
  return (
    <WorkspaceShell role="teacher">
      <SettingsView role="teacher" />
    </WorkspaceShell>
  );
}
