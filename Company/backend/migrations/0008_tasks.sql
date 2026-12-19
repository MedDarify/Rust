CREATE TYPE task_status AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

CREATE TABLE tasks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status      task_status NOT NULL DEFAULT 'TODO',
    assigned_by UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    assigned_to UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_assigned_by ON tasks(assigned_by);
CREATE INDEX idx_tasks_assigned_to ON tasks(assigned_to);

INSERT INTO tasks (title, description, status, assigned_by, assigned_to) VALUES
    ('Setup Axum routes', 'Wire CRUD endpoints for all entities', 'IN_PROGRESS', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'cccccccc-cccc-cccc-cccc-ccccccccccc2'),
    ('Onboard new hires', 'Prepare contracts and equipment', 'TODO', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'cccccccc-cccc-cccc-cccc-ccccccccccc3');