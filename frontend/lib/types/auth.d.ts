export interface AuthUser {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  roles: string[];
  permissions: string[];
  /** Companies the user works in. Only in the list of users. */
  companies_count?: number;
}

/** The signed-in user. */
export interface SessionUser extends AuthUser {
  /** The company being worked in. The roles and permissions are the ones there. */
  company_id: number;
  companies: { id: number; name: string }[];
}

export interface LoginCredentials {
  email: string;
  password: string;
}
