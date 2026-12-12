"use client";

import { WorkspaceShell } from "@/components/workspace-shell";
import { MessagesPage } from "@/components/message-thread";

export default function ParentMessagesPage() {
  return (
    <WorkspaceShell role="parent">
      <MessagesPage role="parent" />
    </WorkspaceShell>
  );
}
