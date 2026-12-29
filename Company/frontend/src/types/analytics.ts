export interface NamedCount {
  name: string;
  count: number;
}

export interface WeekPoint {
  week: string;
  opened: number;
  completed: number;
  cycle_days: number | null;
}

export interface Floor {
  department_id: string;
  department_name: string;
  building_id: string;
  building_name: string;
  people: number;
  todo: number;
  in_progress: number;
  done: number;
  overdue_todo: number;
  overdue_in_progress: number;
}

export interface Overview {
  totals: {
    buildings: number;
    departments: number;
    employees: number;
    tasks: number;
    open_tasks: number;
    overdue_tasks: number;
    done_tasks: number;
    completed_this_week: number;
    completed_last_week: number;
    pending_leave: number;
    away_today: number;
  };
  weeks: WeekPoint[];
  floors: Floor[];
}

export interface TaskAnalytics {
  weeks: WeekPoint[];
  by_status: NamedCount[];
  open_by_priority: NamedCount[];
  workload: Array<{
    employee_id: string;
    name: string;
    todo: number;
    in_progress: number;
    overdue: number;
  }>;
}

export interface PeopleAnalytics {
  by_department: NamedCount[];
  by_role: NamedCount[];
  by_age: NamedCount[];
  headcount: Array<{ month: string; joined: number; headcount: number }>;
  leave_days: Array<{ month: string; vacation: number; sick: number; personal: number }>;
}

export interface Payroll {
  totals: { people: number; total: number; average: number; median: number; unset: number };
  by_department: Array<{
    department_id: string;
    department_name: string;
    people: number;
    total: number;
    average: number;
  }>;
  bands: NamedCount[];
}

export interface Activity {
  id: number;
  actor_id: string | null;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string | null;
  summary: string;
  company_name: string | null;
  created_at: string;
}

export interface ActivityPage {
  items: Activity[];
  total: number;
  page: number;
  per_page: number;
}

export interface ActivityStats {
  total: number;
  previous_total: number;
  active_people: number;
  sign_ins: number;
  deletions: number;
  by_day: Array<{ day: string; created: number; updated: number; deleted: number; signed_in: number }>;
  by_entity: NamedCount[];
  by_actor: NamedCount[];
  by_hour: Array<{ weekday: number; hour: number; count: number }>;
}
