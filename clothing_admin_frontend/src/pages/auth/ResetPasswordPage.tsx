import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { friendlyErrorMessage } from "@/utils/apiError";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.resetPassword({ token, new_password: password });
      navigate("/login", { replace: true });
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Set a new password</h1>
        {!token && (
          <Alert variant="warning" title="Missing reset token">
            This link looks incomplete. Please use the link from your email.
          </Alert>
        )}
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
          {error && <Alert variant="danger">{error}</Alert>}
          <Input
            label="New password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" loading={loading} disabled={!token} className="w-full">
            Reset password
          </Button>
        </form>
        <Link to="/login" className="mt-4 block text-center text-sm text-brand-600 hover:underline">
          Back to login
        </Link>
      </div>
    </div>
  );
}
