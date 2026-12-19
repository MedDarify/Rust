CREATE TABLE departments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    building_id      UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    description      TEXT NOT NULL DEFAULT '',
    admin_id         UUID,
    manager_id       UUID,
    product_owner_id UUID,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_departments_building_id ON departments(building_id);

INSERT INTO departments (id, building_id, name, description) VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Engineering', 'Backend, frontend, and DevOps'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Human Resources', 'People ops and recruitment'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Finance', 'Accounting and payroll');