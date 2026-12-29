import type { Metadata } from "next";
import { Suspense } from "react";

import { Allowed } from "@/components/shared/Allowed";
import { TasksPage } from "@/features/tasks/TasksPage";

export const metadata: Metadata = { title: "Tasks" };

export default function Page() {
  return (
    <Allowed needs="read_tasks">
      <Suspense>
        <TasksPage />
      </Suspense>
    </Allowed>
  );
}
