import { api } from "../apiService";
import { PREK_ROLES, PrekRole } from "@/constants/roles";
import { resetPassword } from "../userService";

export interface NationalHeadRef {
  _id?: string;
  id?: string;
  name?: string;
  username?: string;
  email?: string;
}

export interface PreKUser {
  _id: string;
  id?: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  role: PrekRole | string;
  zone?: string;
  zones?: string[];
  nationalHead?: NationalHeadRef | string | null;
  region?: string;
  cluster?: string;
  clusters?: string[];
  centres?: string[];
  permissions?: string[];
  status?: "active" | "inactive" | string;
  isActive?: boolean;
  isLocked?: boolean;
  failedLoginAttempts?: number;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GetUsersParams {
  role?: string;
  zone?: string;
  nationalHead?: string;
  cluster?: string;
  status?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc" | string;
  page?: number;
  limit?: number | string;
}

export interface GetUsersResponse {
  success: boolean;
  data: PreKUser[];
  total?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateUserData {
  name: string;
  username: string;
  email?: string;
  phone?: string;
  password?: string;
  role: string;
  zone?: string;
  zones?: string[];
  nationalHead?: string | null;
  cluster?: string;
  clusters?: string[];
  centres?: string[];
  confirmClusterOverlap?: boolean;
}

export const userService = {
  // GET /api/users
  getUsers: async (params?: GetUsersParams): Promise<GetUsersResponse> => {
    return await api.get<GetUsersResponse>("/users", params);
  },

  // POST /api/users
  createUser: async (data: CreateUserData): Promise<any> => {
    return await api.post<any>("/users", data);
  },

  // PUT /api/users/:id
  updateUser: async (id: string, data: Partial<CreateUserData>): Promise<any> => {
    return await api.put<any>(`/users/${id}`, data);
  },

  // PUT /api/users/:id/unlock (Unlock locked accounts)
  unlockUser: async (id: string): Promise<any> => {
    return await api.put<any>(`/users/${id}/unlock`, {});
  },

  // PUT /api/users/:id/reset-password
  resetUserPassword: async (id: string, newPassword?: string): Promise<any> => {
    return await api.put<any>(`/users/${id}/reset-password`, { password: newPassword });
  },

  // PUT /api/users/:id/status (Toggle active/inactive)
  updateUserStatus: async (id: string, status: string | boolean): Promise<any> => {
    const statusVal = typeof status === "boolean" ? (status ? "active" : "inactive") : status;
    return await api.put<any>(`/users/${id}/status`, { status: statusVal });
  },

  // DELETE /api/users/:id
  deleteUser: async (id: string): Promise<any> => {
    return await api.delete<any>(`/users/${id}`);
  },

  // POST /auth/reset-password (Self-service public reset)
  selfResetPassword: async (data: { username: string; newPassword: string }): Promise<any> => {
    return await resetPassword(data.username, data.newPassword);
  },

  // POST /api/users/bulk-import-rso
  bulkImportRSO: async (file: File): Promise<BulkImportRSOResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    return await api.post<BulkImportRSOResponse>("/users/bulk-import-rso", formData);
  },

  // POST /api/users/bulk-import-bm (Central only; multipart field "file")
  bulkImportBM: async (
    file: File,
    confirmClusterOverlap = false
  ): Promise<BulkImportBMResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    if (confirmClusterOverlap) {
      formData.append("confirmClusterOverlap", "true");
    }
    return await api.post<BulkImportBMResponse>("/users/bulk-import-bm", formData);
  },

  // POST /api/users/bulk-import-aom (Central / users.bulk_import; multipart field "file")
  bulkImportAOM: async (file: File): Promise<BulkImportAOMResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    return await api.post<BulkImportAOMResponse>("/users/bulk-import-aom", formData);
  },

  // GET /api/permissions
  getPermissionsCatalog: async (): Promise<any> => {
    return await api.get<any>("/permissions");
  },

  // GET /api/users/:id/permissions
  getUserPermissions: async (id: string): Promise<any> => {
    return await api.get<any>(`/users/${id}/permissions`);
  },

  // PUT /api/users/:id/permissions
  updateUserPermissions: async (id: string, permissions: string[]): Promise<any> => {
    return await api.put<any>(`/users/${id}/permissions`, { permissions });
  },
};

export interface BulkImportAOMResponse {
  success: boolean;
  message?: string;
  summary?: {
    totalRows: number;
    createdCount: number;
    failedCount: number;
  };
  created?: Array<{
    row: number;
    id: string;
    name: string;
    username: string;
    email?: string;
    phone?: string;
    role: string;
    zone?: string;
    zones?: string[];
    cluster?: string;
    clusters?: string[];
    centres?: string[];
    isActive?: boolean;
  }>;
  failed?: Array<{
    row: number;
    username?: string;
    email?: string;
    centres?: string;
    reason: string;
  }>;
}

export interface BulkImportBMResponse {
  success: boolean;
  message?: string;
  summary?: {
    totalRows: number;
    createdCount: number;
    failedCount: number;
  };
  created?: any[];
  failed?: Array<{
    row: number;
    username?: string;
    email?: string;
    cluster?: string;
    reason: string;
    requiresConfirmation?: boolean;
  }>;
}

export interface BulkImportRSOResponse {
  success: boolean;
  message?: string;
  summary?: {
    totalRows: number;
    createdCount: number;
    failedCount: number;
  };
  created?: any[];
  failed?: Array<{
    row: number;
    username?: string;
    email?: string;
    reason: string;
  }>;
}
