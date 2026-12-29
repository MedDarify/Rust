-- Access control used by src/core: permissions per role, plus account state.

ALTER TABLE employees
    ADD COLUMN job_title     TEXT NOT NULL DEFAULT '',
    ADD COLUMN is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    -- Raised whenever a password changes, so older sessions stop working.
    ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN last_login_at TIMESTAMPTZ;

INSERT INTO roles (name, description) VALUES
    ('company_admin', 'Full access to their own company');

-- Say what each role can do in the app today.
UPDATE roles SET description = new.text
FROM (VALUES
    ('super_admin',      'Everything, in every company'),
    ('hr_manager',       'People, departments, tasks and time off'),
    ('finance_manager',  'Salaries, payroll and company analytics'),
    ('facility_manager', 'Buildings and the work in them'),
    ('team_lead',        'Gives out tasks and approves time off for the team'),
    ('employee',         'Their own profile, tasks and time off')
) AS new(name, text)
WHERE roles.name = new.name;

INSERT INTO permissions (name, description) VALUES
    ('manage_company',   'Edit the company profile'),
    ('manage_buildings', 'Create, edit and delete buildings'),
    ('manage_people',    'Create, edit and delete employees'),
    ('manage_salaries',  'See and change salaries and payroll'),
    ('manage_roles',     'Give roles and permissions to people'),
    ('approve_leave',    'Approve or reject time off'),
    ('view_analytics',   'See company analytics'),
    ('view_activity',    'See the log of everything people do');

CREATE TABLE role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- The two administrator roles hold every permission.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r CROSS JOIN permissions p
WHERE r.name IN ('super_admin', 'company_admin');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM (VALUES
    ('hr_manager',       'read_tasks'),
    ('hr_manager',       'assign_tasks'),
    ('hr_manager',       'manage_people'),
    ('hr_manager',       'manage_dept'),
    ('hr_manager',       'approve_leave'),
    ('hr_manager',       'view_analytics'),
    ('finance_manager',  'read_tasks'),
    ('finance_manager',  'manage_salaries'),
    ('finance_manager',  'view_analytics'),
    ('facility_manager', 'read_tasks'),
    ('facility_manager', 'assign_tasks'),
    ('facility_manager', 'manage_buildings'),
    ('facility_manager', 'view_analytics'),
    ('team_lead',        'read_tasks'),
    ('team_lead',        'assign_tasks'),
    ('team_lead',        'approve_leave'),
    ('team_lead',        'view_analytics'),
    ('employee',         'read_tasks')
) AS grants(role_name, permission_name)
JOIN roles r ON r.name = grants.role_name
JOIN permissions p ON p.name = grants.permission_name;
