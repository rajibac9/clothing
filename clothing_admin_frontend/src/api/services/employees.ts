import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  Department,
  DepartmentInput,
  EmergencyContact,
  EmergencyContactInput,
  Employee,
  EmployeeAddress,
  EmployeeAddressInput,
  EmployeeCompensationInput,
  EmployeeCompensationProfile,
  EmployeeDocument,
  EmployeeDocumentInput,
  EmployeeInput,
  JobPosition,
  JobPositionInput,
} from "@/types/employees";

export const employeesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Employee>> {
    const res = await apiClient.get<PaginatedResponse<Employee>>("/employees/", { params });
    return res.data;
  },
  async get(id: string): Promise<Employee> {
    const res = await apiClient.get<SuccessEnvelope<Employee>>(`/employees/${id}/`);
    return res.data.data;
  },
  async create(input: EmployeeInput & { first_name: string; last_name: string; hire_date: string }): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>("/employees/", input);
    return res.data.data;
  },
  async update(id: string, input: EmployeeInput): Promise<Employee> {
    const res = await apiClient.patch<SuccessEnvelope<Employee>>(`/employees/${id}/`, input);
    return res.data.data;
  },
  /** Only while the record has no lifecycle history at all -- otherwise
   * the backend rejects it and a lifecycle action must be used instead. */
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/employees/${id}/`);
  },
  async activate(id: string): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/activate/`);
    return res.data.data;
  },
  async suspend(id: string): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/suspend/`);
    return res.data.data;
  },
  async terminate(id: string, input: { termination_date?: string; termination_reason: string }): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/terminate/`, input);
    return res.data.data;
  },
  async resign(id: string, input: { termination_date?: string; termination_reason?: string }): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/resign/`, input);
    return res.data.data;
  },
  async retire(id: string, input: { termination_date?: string; termination_reason?: string }): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/retire/`, input);
    return res.data.data;
  },
  async assignBranch(id: string, branchId: string | null): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/assign-branch/`, { branch_id: branchId });
    return res.data.data;
  },
  async assignWarehouse(id: string, warehouseId: string | null): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/assign-warehouse/`, { warehouse_id: warehouseId });
    return res.data.data;
  },
  async linkUser(id: string, userId: string): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/link-user/`, { user_id: userId });
    return res.data.data;
  },
  async unlinkUser(id: string): Promise<Employee> {
    const res = await apiClient.post<SuccessEnvelope<Employee>>(`/employees/${id}/unlink-user/`);
    return res.data.data;
  },
  async addAddress(id: string, input: EmployeeAddressInput): Promise<EmployeeAddress> {
    const res = await apiClient.post<SuccessEnvelope<EmployeeAddress>>(`/employees/${id}/addresses/`, input);
    return res.data.data;
  },
  async addEmergencyContact(id: string, input: EmergencyContactInput): Promise<EmergencyContact> {
    const res = await apiClient.post<SuccessEnvelope<EmergencyContact>>(`/employees/${id}/emergency-contacts/`, input);
    return res.data.data;
  },
  async addDocument(id: string, input: EmployeeDocumentInput): Promise<EmployeeDocument> {
    const res = await apiClient.post<SuccessEnvelope<EmployeeDocument>>(`/employees/${id}/documents/`, input);
    return res.data.data;
  },
  async addCompensation(id: string, input: EmployeeCompensationInput): Promise<EmployeeCompensationProfile> {
    const res = await apiClient.post<SuccessEnvelope<EmployeeCompensationProfile>>(`/employees/${id}/compensation/`, input);
    return res.data.data;
  },
  async compensationHistory(id: string, params?: ListParams): Promise<PaginatedResponse<EmployeeCompensationProfile>> {
    const res = await apiClient.get<PaginatedResponse<EmployeeCompensationProfile>>(`/employees/${id}/compensation/`, { params });
    return res.data;
  },
};

export const employeeAddressesApi = {
  async update(id: number, input: EmployeeAddressInput): Promise<EmployeeAddress> {
    const res = await apiClient.patch<SuccessEnvelope<EmployeeAddress>>(`/employee-addresses/${id}/`, input);
    return res.data.data;
  },
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/employee-addresses/${id}/`);
  },
};

export const emergencyContactsApi = {
  async update(id: number, input: EmergencyContactInput): Promise<EmergencyContact> {
    const res = await apiClient.patch<SuccessEnvelope<EmergencyContact>>(`/emergency-contacts/${id}/`, input);
    return res.data.data;
  },
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/emergency-contacts/${id}/`);
  },
};

export const employeeDocumentsApi = {
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/employee-documents/${id}/`);
  },
};

export const departmentsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Department>> {
    const res = await apiClient.get<PaginatedResponse<Department>>("/departments/", { params });
    return res.data;
  },
  async create(input: DepartmentInput & { name: string; code: string }): Promise<Department> {
    const res = await apiClient.post<SuccessEnvelope<Department>>("/departments/", input);
    return res.data.data;
  },
  async update(id: string, input: DepartmentInput): Promise<Department> {
    const res = await apiClient.patch<SuccessEnvelope<Department>>(`/departments/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/departments/${id}/`);
  },
};

export const jobPositionsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<JobPosition>> {
    const res = await apiClient.get<PaginatedResponse<JobPosition>>("/job-positions/", { params });
    return res.data;
  },
  async create(input: JobPositionInput & { name: string; code: string }): Promise<JobPosition> {
    const res = await apiClient.post<SuccessEnvelope<JobPosition>>("/job-positions/", input);
    return res.data.data;
  },
  async update(id: string, input: JobPositionInput): Promise<JobPosition> {
    const res = await apiClient.patch<SuccessEnvelope<JobPosition>>(`/job-positions/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/job-positions/${id}/`);
  },
};
