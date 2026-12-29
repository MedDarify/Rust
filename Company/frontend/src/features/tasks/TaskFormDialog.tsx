"use client";

import { DateField } from "@/components/shared/DatePicker";
import { SelectField, TextAreaField, TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL } from "@/constant/labels";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Employee, Task, TaskPriority } from "@/types/types";
import { text } from "@/utils/form";

/** Creates a task, or edits `task` when it is given. */
export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  assignTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task;
  /** Preselected person for a new task. */
  assignTo?: string;
}) {
  const { data: people } = useApi<Employee[]>(open ? "/api/employees" : null);
  const available = people?.filter((person) => person.is_active || person.id === task?.assigned_to);

  const save = (form: FormData) => {
    const body = {
      title: text(form, "title"),
      description: text(form, "description"),
      assigned_to: text(form, "assigned_to"),
      priority: text(form, "priority") as TaskPriority,
      due_date: text(form, "due_date") || null,
    };
    return task ? api.tasks.update(task.id, body) : api.tasks.create(body);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? "Edit task" : "New task"}
      description={task ? undefined : "The person you choose gets a notification."}
      submitLabel={task ? "Save task" : "Give out task"}
      successMessage={task ? "Task saved" : "Task given out"}
      onSubmit={save}
    >
      <TextField label="Title" name="title" required maxLength={200} defaultValue={task?.title} autoFocus />
      <TextAreaField label="Details" name="description" maxLength={4000} defaultValue={task?.description} />
      {available ? (
        <SelectField label="Who does it" name="assigned_to" required defaultValue={task?.assigned_to ?? assignTo ?? ""}>
          <option value="" disabled>
            Choose a person
          </option>
          {available.map((person) => (
            <option key={person.id} value={person.id}>
              {person.firstname} {person.lastname} ({person.department_name})
            </option>
          ))}
        </SelectField>
      ) : (
        <SelectField label="Who does it" name="assigned_to" disabled required>
          <option>Loading people</option>
        </SelectField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Priority" name="priority" defaultValue={task?.priority ?? "MEDIUM"}>
          {TASK_PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {TASK_PRIORITY_LABEL[priority]}
            </option>
          ))}
        </SelectField>
        <DateField label="Due date" name="due_date" defaultValue={task?.due_date} clearable />
      </div>
    </FormDialog>
  );
}
