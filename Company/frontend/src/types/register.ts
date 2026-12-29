/**
 * Opens a company with its first building, department and admin account. The
 * backend saves all of it or none of it, so there is nothing to undo here.
 */
export interface RegisterInput {
  company_name: string;
  company_description?: string;
  building_name: string;
  building_address?: string;
  department_name: string;
  /** Further departments in the same building. */
  more_departments?: string[];
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  phone?: string;
  age: number;
  password: string;
}
