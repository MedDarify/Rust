CREATE TYPE task_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

ALTER TABLE tasks
    ADD COLUMN priority     task_priority NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN due_date     DATE,
    ADD COLUMN completed_at TIMESTAMPTZ,
    ADD COLUMN updated_at   TIMESTAMPTZ NOT NULL DEFAULT now();

-- Tasks finished before this migration have no recorded finish time.
UPDATE tasks SET completed_at = created_at WHERE status = 'DONE';

CREATE INDEX idx_tasks_created_at ON tasks(created_at);
CREATE INDEX idx_tasks_completed_at ON tasks(completed_at);
