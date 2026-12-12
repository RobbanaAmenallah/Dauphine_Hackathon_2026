"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { MessagesPage } from "@/components/message-thread";

export default function TeacherMessagesPage() {
  return (
    <WorkspaceShell role="teacher">
      <MessagesPage role="teacher" />
    </WorkspaceShell>
  );
}
