CREATE TABLE employees (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id    UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    building_id   UUID NOT NULL REFERENCES buildings(id) ON DELETE RESTRICT,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    firstname     TEXT NOT NULL,
    lastname      TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    password      TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    phone         TEXT NOT NULL DEFAULT '',
    age           INTEGER NOT NULL CHECK (age >= 16),
    salary        DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK (salary >= 0),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE departments
    ADD CONSTRAINT fk_departments_admin
        FOREIGN KEY (admin_id) REFERENCES employees(id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_departments_manager
        FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_departments_product_owner
        FOREIGN KEY (product_owner_id) REFERENCES employees(id) ON DELETE SET NULL;

CREATE INDEX idx_employees_company_id ON employees(company_id);
CREATE INDEX idx_employees_building_id ON employees(building_id);
CREATE INDEX idx_employees_department_id ON employees(department_id);

INSERT INTO employees (
    id, company_id, building_id, department_id,
    firstname, lastname, username, password, email, phone, age, salary
) VALUES
    (
        'cccccccc-cccc-cccc-cccc-ccccccccccc1',
        '11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
        'Karim', 'Benali', 'kbenali', 'hashed_pw_1', 'karim@atlastech.ma', '+212600000001', 34, 42000.0
    ),
    (
        'cccccccc-cccc-cccc-cccc-ccccccccccc2',
        '11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
        'Salma', 'Idrissi', 'sidrissi', 'hashed_pw_2', 'salma@atlastech.ma', '+212600000002', 28, 32000.0
    ),
    (
        'cccccccc-cccc-cccc-cccc-ccccccccccc3',
        '11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
        'Youssef', 'Alami', 'yalami', 'hashed_pw_3', 'youssef@atlastech.ma', '+212600000003', 31, 29000.0
    );

UPDATE departments
SET admin_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1',
    manager_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1'
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';