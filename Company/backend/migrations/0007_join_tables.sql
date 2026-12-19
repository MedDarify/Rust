CREATE TABLE employee_roles (
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    role_id     UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (employee_id, role_id)
);

CREATE TABLE employee_permissions (
    employee_id   UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (employee_id, permission_id)
);

CREATE TABLE department_roles (
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (department_id, role_id)
);

INSERT INTO employee_roles (employee_id, role_id)
SELECT 'cccccccc-cccc-cccc-cccc-ccccccccccc1'::uuid, id FROM roles WHERE name = 'super_admin'
UNION ALL
SELECT 'cccccccc-cccc-cccc-cccc-ccccccccccc2'::uuid, id FROM roles WHERE name = 'employee'
UNION ALL
SELECT 'cccccccc-cccc-cccc-cccc-ccccccccccc3'::uuid, id FROM roles WHERE name = 'hr_manager';

INSERT INTO employee_permissions (employee_id, permission_id)
SELECT 'cccccccc-cccc-cccc-cccc-ccccccccccc1'::uuid, id FROM permissions
UNION ALL
SELECT 'cccccccc-cccc-cccc-cccc-ccccccccccc2'::uuid, id FROM permissions WHERE name = 'read_tasks';

INSERT INTO department_roles (department_id, role_id)
SELECT 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1'::uuid, id FROM roles WHERE name IN ('team_lead', 'employee')
UNION ALL
SELECT 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2'::uuid, id FROM roles WHERE name IN ('hr_manager', 'employee');