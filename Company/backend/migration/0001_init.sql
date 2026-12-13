-- Initial schema: company roles.

CREATE TABLE roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO roles (name, description) VALUES
    ('super_admin',      'Full access to the whole system'),
    ('hr_manager',       'Employees, contracts, vacation policy and approvals'),
    ('finance_manager',  'Salaries, payslips and payments'),
    ('facility_manager', 'Buildings, services and maintenance'),
    ('team_lead',        'Manages a team and approves its vacation requests'),
    ('employee',         'Own profile, payslips and vacation requests');