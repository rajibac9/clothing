import { apiClient } from "@/api/client";
import type { SuccessEnvelope } from "@/types/api";
import type { User } from "@/types/auth";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResult {
  message: string;
  access: string;
  user: User;
}

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResult> {
    // LoginView's own response is NOT wrapped by SuccessEnvelopeMixin's
    // usual {success, message, data} shape for `access`/`user` -- see
    // apps/accounts/views.py: it returns them flattened at the top level
    // alongside `message`. finalize_response only nests fields OTHER than
    // `message` under `data` when the payload is a plain dict without
    // "results" -- so the real wire shape is
    // {success, message, data: {access, user}}.
    const res = await apiClient.post<SuccessEnvelope<{ access: string; user: User }>>("/auth/login/", payload);
    return { message: res.data.message, access: res.data.data.access, user: res.data.data.user };
  },

  async refresh(): Promise<{ access: string }> {
    const res = await apiClient.post<SuccessEnvelope<{ access: string }>>("/auth/token/refresh/");
    return res.data.data;
  },

  async logout(): Promise<void> {
    await apiClient.post("/auth/logout/");
  },

  async me(): Promise<User> {
    const res = await apiClient.get<SuccessEnvelope<User>>("/auth/me/");
    return res.data.data;
  },

  async register(payload: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    phone?: string;
  }): Promise<{ message: string }> {
    const res = await apiClient.post<SuccessEnvelope<Record<string, never>> & { message: string }>(
      "/auth/register/",
      payload,
    );
    return { message: res.data.message };
  },

  async verifyEmail(token: string): Promise<void> {
    await apiClient.post("/auth/email/verify/", { token });
  },

  async resendVerification(email: string): Promise<void> {
    await apiClient.post("/auth/email/resend/", { email });
  },

  async forgotPassword(email: string): Promise<void> {
    await apiClient.post("/auth/password/forgot/", { email });
  },

  async resetPassword(payload: { token: string; new_password: string }): Promise<void> {
    await apiClient.post("/auth/password/reset/", payload);
  },

  async changePassword(payload: { old_password: string; new_password: string }): Promise<void> {
    await apiClient.post("/auth/password/change/", payload);
  },
};
