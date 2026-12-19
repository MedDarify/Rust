CREATE TABLE permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO permissions (name, description) VALUES
    ('read_tasks',   'View assigned tasks'),
    ('assign_tasks', 'Create and assign workload'),
    ('manage_dept',  'Administer department settings and members');