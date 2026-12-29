-- Sample people, tasks, time off and history for trying the app out.
-- Loaded once by core::demo, only when SEED_DEMO_DATA=true.
-- Only touches the two sample companies: anyone who signed up keeps their own data as it is.
SELECT setseed(0.42);

UPDATE companies SET created_at = now() - interval '14 months' WHERE id = '11111111-1111-1111-1111-111111111111';
UPDATE employees SET created_at = now() - interval '13 months' WHERE id::text LIKE 'cccccccc-cccc-cccc-cccc-ccccccccccc_';

INSERT INTO buildings (id, company_id, name, address) VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', '22222222-2222-2222-2222-222222222222', 'Tanger Med Depot', 'Zone Franche, Tangier')
ON CONFLICT DO NOTHING;

INSERT INTO departments (id, building_id, name, description) VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Facilities', 'Buildings, safety and maintenance'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Product Design', 'Research, interface and brand'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'Fleet', 'Trucks, drivers and routes')
ON CONFLICT DO NOTHING;

UPDATE employees SET job_title = 'Chief Technology Officer' WHERE username = 'kbenali' AND job_title = '';
UPDATE employees SET job_title = 'Backend Engineer' WHERE username = 'sidrissi' AND job_title = '';
UPDATE employees SET job_title = 'Head of People' WHERE username = 'yalami' AND job_title = '';

INSERT INTO employees (company_id, building_id, department_id, firstname, lastname, username, password,
                       email, phone, job_title, age, salary, created_at)
SELECT b.company_id, b.id, d.id, p.firstname, p.lastname, p.username, 'no-password-yet',
       p.username || CASE WHEN d.name = 'Fleet' THEN '@maghreblog.ma' ELSE '@atlastech.ma' END,
       '+2126' || lpad((10000000 + row_number() OVER ())::text, 8, '0'),
       p.job_title, p.age, p.salary, now() - make_interval(days => p.days_ago)
FROM (VALUES
    ('Nadia',   'Cherkaoui', 'ncherkaoui', 'Engineering',     'Engineering Lead',     38, 39000, 372),
    ('Omar',    'Tazi',      'otazi',      'Engineering',     'DevOps Engineer',      33, 31000, 330),
    ('Imane',   'Berrada',   'iberrada',   'Engineering',     'Frontend Engineer',    27, 24000, 262),
    ('Anas',    'Lahlou',    'alahlou',    'Engineering',     'Backend Engineer',     30, 28000, 215),
    ('Hajar',   'Naciri',    'hnaciri',    'Engineering',     'QA Engineer',          26, 19500, 140),
    ('Mehdi',   'Sqalli',    'msqalli',    'Engineering',     'Mobile Engineer',      29, 26000, 68),
    ('Rim',     'Ouazzani',  'rouazzani',  'Engineering',     'Junior Engineer',      23, 14000, 21),
    ('Leila',   'Mansouri',  'lmansouri',  'Human Resources', 'Recruiter',            35, 18500, 301),
    ('Hamza',   'Filali',    'hfilali',    'Human Resources', 'People Partner',       41, 22000, 183),
    ('Samir',   'Bennis',    'sbennis',    'Finance',         'Finance Manager',      46, 37000, 360),
    ('Ghita',   'El Fassi',  'gelfassi',   'Finance',         'Accountant',           32, 21000, 244),
    ('Rachid',  'Amrani',    'ramrani',    'Finance',         'Payroll Specialist',   51, 23500, 120),
    ('Zineb',   'Kabbaj',    'zkabbaj',    'Facilities',      'Facility Manager',     44, 25500, 340),
    ('Khalid',  'Ziani',     'kziani',     'Facilities',      'Maintenance Lead',     57, 16500, 275),
    ('Sofia',   'Rami',      'srami',      'Facilities',      'Safety Officer',       36, 17500, 96),
    ('Yasmine', 'Hajji',     'yhajji',     'Product Design',  'Design Lead',          34, 33000, 290),
    ('Adil',    'Bouzidi',   'abouzidi',   'Product Design',  'Product Designer',     28, 23000, 160),
    ('Kenza',   'Slaoui',    'kslaoui',    'Product Design',  'UX Researcher',        31, 22500, 45),
    ('Tariq',   'Mernissi',  'tmernissi',  'Fleet',           'Operations Director',  49, 34000, 350),
    ('Salwa',   'Daoudi',    'sdaoudi',    'Fleet',           'Route Planner',        30, 17000, 190),
    ('Brahim',  'Ait Ali',   'baitali',    'Fleet',           'Fleet Mechanic',       42, 13500, 88)
) AS p(firstname, lastname, username, department, job_title, age, salary, days_ago)
JOIN departments d ON d.name = p.department AND d.id::text LIKE 'bbbbbbbb-%'
JOIN buildings b ON b.id = d.building_id
ON CONFLICT DO NOTHING;

INSERT INTO employee_roles (employee_id, role_id)
SELECT e.id, r.id
FROM employees e
JOIN roles r ON r.name = CASE e.username
        WHEN 'ncherkaoui' THEN 'team_lead'
        WHEN 'yhajji'     THEN 'team_lead'
        WHEN 'sbennis'    THEN 'finance_manager'
        WHEN 'zkabbaj'    THEN 'facility_manager'
        WHEN 'tmernissi'  THEN 'company_admin'
        ELSE 'employee' END
WHERE e.password = 'no-password-yet'
ON CONFLICT DO NOTHING;

UPDATE departments d SET manager_id = e.id
FROM employees e
WHERE d.manager_id IS NULL AND e.department_id = d.id
  AND e.username IN ('yalami', 'sbennis', 'zkabbaj', 'yhajji', 'tmernissi');
UPDATE departments d SET product_owner_id = e.id
FROM employees e
WHERE d.product_owner_id IS NULL AND e.department_id = d.id AND e.username IN ('ncherkaoui', 'kslaoui');

-- About twelve weeks of work. Older tasks are mostly finished.
WITH titles(department, titles) AS (VALUES
    ('Engineering', ARRAY['Fix the session timeout bug', 'Add indexes to the tasks table', 'Upgrade the CI runners',
        'Review the payment service', 'Write API tests for buildings', 'Cut cold start on staging',
        'Move file uploads to object storage', 'Trace the slow search query', 'Rotate the database credentials']),
    ('Human Resources', ARRAY['Interview backend candidates', 'Update the vacation policy', 'Prepare onboarding for January',
        'Renew the health insurance contract', 'Collect mid-year reviews']),
    ('Finance', ARRAY['Close the monthly accounts', 'Check supplier invoices', 'Prepare the VAT declaration',
        'Forecast next quarter', 'Reconcile the travel expenses']),
    ('Facilities', ARRAY['Inspect the HQ lift', 'Renew the fire safety certificate', 'Replace the lobby lighting',
        'Service the air conditioning', 'Audit the access badges']),
    ('Product Design', ARRAY['Redesign the task board', 'Test sign-up with five customers', 'Draw the new icon set',
        'Document the color tokens', 'Map the onboarding journey']),
    ('Fleet', ARRAY['Service truck 14', 'Plan the Agadir route', 'Replace winter tyres', 'Check driver logbooks'])
),
staff AS (
    SELECT e.id, e.company_id, d.name AS department, row_number() OVER (ORDER BY e.username) AS n, count(*) OVER () AS total
    FROM employees e JOIN departments d ON d.id = e.department_id
    WHERE e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
),
draft AS (
    SELECT s.id AS assigned_to, s.company_id,
           titles.titles[1 + (i / s.total + s.n)::int % cardinality(titles.titles)] AS title,
           now() - make_interval(hours => (random() * 12 * 7 * 24)::int) AS created_at,
           random() AS luck, random() AS pace, random() AS weight
    FROM generate_series(0, 189) AS i
    JOIN staff s ON s.n = 1 + (i * 7) % s.total
    JOIN titles ON titles.department = s.department
),
dated AS (
    SELECT draft.*, created_at + make_interval(hours => (12 + pace * 200)::int) AS finish
    FROM draft
),
sorted AS (
    SELECT dated.*, finish < now() AND luck < 0.91 AS done,
           (created_at + make_interval(days => 5 + (weight * 16)::int))::date AS due
    FROM dated
)
INSERT INTO tasks (title, description, status, priority, due_date, assigned_by, assigned_to, created_at, updated_at, completed_at)
SELECT title, '',
       (CASE WHEN done THEN 'DONE'
             WHEN (luck * 1000)::int % 2 = 0 THEN 'IN_PROGRESS' ELSE 'TODO' END)::task_status,
       (CASE WHEN weight < 0.2 THEN 'LOW' WHEN weight < 0.65 THEN 'MEDIUM'
             WHEN weight < 0.9 THEN 'HIGH' ELSE 'URGENT' END)::task_priority,
       -- Most open work is still on time; some is late.
       CASE WHEN done OR pace > 0.7 THEN due ELSE GREATEST(due, current_date + (weight * 14)::int) END,
       COALESCE((SELECT m.id FROM employees m WHERE m.company_id = sorted.company_id
                   AND m.username IN ('kbenali', 'yalami', 'ncherkaoui', 'zkabbaj', 'yhajji', 'tmernissi')
                 ORDER BY md5(m.id::text || sorted.created_at::text) LIMIT 1), assigned_to),
       assigned_to, created_at, LEAST(finish, now()),
       CASE WHEN done THEN finish END
FROM sorted;

INSERT INTO leave_requests (employee_id, kind, status, start_date, end_date, reason, decided_by, decided_at, created_at)
SELECT e.id,
       (CASE WHEN r.pick < 0.65 THEN 'VACATION' WHEN r.pick < 0.85 THEN 'SICK' ELSE 'PERSONAL' END)::leave_kind,
       (CASE WHEN r.start > current_date + 3 THEN 'PENDING' WHEN r.pick > 0.93 THEN 'REJECTED' ELSE 'APPROVED' END)::leave_status,
       r.start, r.start + r.length,
       CASE WHEN r.pick < 0.65 THEN 'Family trip' WHEN r.pick < 0.85 THEN 'Doctor''s note attached' ELSE 'Moving house' END,
       CASE WHEN r.start <= current_date + 3 THEN boss.id END,
       CASE WHEN r.start <= current_date + 3 THEN r.start - interval '9 days' END,
       r.start - interval '12 days'
FROM (SELECT id, company_id, row_number() OVER (ORDER BY username) AS n FROM employees
      WHERE company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')) AS e
CROSS JOIN LATERAL (
    SELECT random() AS pick, 1 + (random() * 7)::int AS length,
           current_date - 330 + ((e.n * 53 + k * 118) % 352)::int AS start
    FROM generate_series(1, 2) AS k
) AS r
JOIN employees boss ON boss.company_id = e.company_id AND boss.username IN ('kbenali', 'tmernissi')
WHERE boss.id <> e.id;

-- History for the admin charts, rebuilt from the rows above.
INSERT INTO activity_logs (company_id, actor_id, actor_name, action, entity, entity_id, summary, created_at)
SELECT g.company_id, g.id, g.firstname || ' ' || g.lastname, 'create', 'task', t.id,
       'Gave "' || t.title || '" to ' || e.firstname || ' ' || e.lastname, t.created_at
FROM tasks t JOIN employees g ON g.id = t.assigned_by JOIN employees e ON e.id = t.assigned_to
WHERE g.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
UNION ALL
SELECT e.company_id, e.id, e.firstname || ' ' || e.lastname, 'update', 'task', t.id,
       'Moved "' || t.title || '" to done', t.completed_at
FROM tasks t JOIN employees e ON e.id = t.assigned_to WHERE t.completed_at IS NOT NULL
  AND e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
UNION ALL
SELECT e.company_id, e.id, e.firstname || ' ' || e.lastname, 'create', 'leave', l.id,
       'Asked for time off from ' || l.start_date || ' to ' || l.end_date, LEAST(l.created_at, now())
FROM leave_requests l JOIN employees e ON e.id = l.employee_id
WHERE e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
UNION ALL
SELECT b.company_id, b.id, b.firstname || ' ' || b.lastname, 'update', 'leave', l.id,
       (CASE WHEN l.status = 'APPROVED' THEN 'Approved' ELSE 'Rejected' END) || ' time off for ' || e.firstname || ' ' || e.lastname,
       LEAST(l.decided_at, now())
FROM leave_requests l JOIN employees e ON e.id = l.employee_id JOIN employees b ON b.id = l.decided_by
WHERE e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

-- Weekday sign-ins, mostly in the morning.
INSERT INTO activity_logs (company_id, actor_id, actor_name, action, entity, summary, created_at)
SELECT e.company_id, e.id, e.firstname || ' ' || e.lastname, 'sign_in', 'session', 'Signed in', at
FROM employees e
CROSS JOIN generate_series(0, 83) AS ago
CROSS JOIN LATERAL (
    SELECT (current_date - ago)::timestamptz
           + make_interval(mins => (8 * 60 + (random() * random() * 9 * 60))::int) AS at, random() AS luck
    WHERE e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
) AS visit
WHERE at < now() AND at > e.created_at AND luck < CASE WHEN extract(isodow FROM at) < 6 THEN 0.55 ELSE 0.06 END;

UPDATE employees e SET last_login_at = seen.at
FROM (SELECT actor_id, max(created_at) AS at FROM activity_logs WHERE action = 'sign_in'
        AND company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') GROUP BY actor_id) AS seen
WHERE e.id = seen.actor_id;

INSERT INTO activity_logs (company_id, actor_id, actor_name, action, entity, summary, created_at)
SELECT e.company_id, e.id, e.firstname || ' ' || e.lastname, 'delete', 'task',
       'Deleted "Duplicate of an older task"', now() - make_interval(hours => (n * 97)::int)
FROM employees e CROSS JOIN generate_series(1, 9) AS n WHERE e.username = 'kbenali';

INSERT INTO notifications (employee_id, kind, title, body, link, read_at, created_at)
SELECT t.assigned_to, 'task', g.firstname || ' ' || g.lastname || ' gave you a task', t.title,
       '/dashboard/tasks?task=' || t.id,
       CASE WHEN t.status = 'DONE' THEN t.completed_at END, t.created_at
FROM tasks t JOIN employees g ON g.id = t.assigned_by
WHERE g.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
  AND t.assigned_by <> t.assigned_to AND t.created_at > now() - interval '21 days'
UNION ALL
SELECT t.assigned_by, 'task_done', e.firstname || ' ' || e.lastname || ' finished a task', t.title,
       '/dashboard/tasks?task=' || t.id,
       CASE WHEN t.completed_at < now() - interval '4 days' THEN t.completed_at END, t.completed_at
FROM tasks t JOIN employees e ON e.id = t.assigned_to
WHERE e.company_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
  AND t.assigned_by <> t.assigned_to AND t.completed_at > now() - interval '14 days';

-- Marks the demo data as loaded, so it is never loaded twice.
INSERT INTO activity_logs (company_id, actor_id, actor_name, action, entity, summary)
SELECT company_id, id, firstname || ' ' || lastname, 'create', 'demo', 'Loaded the demo data'
FROM employees WHERE username = 'kbenali';
