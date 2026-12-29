import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { friendlyErrorMessage } from "@/utils/apiError";

import { AuthLayout } from "./AuthLayout";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  // The first password of a new shop's owner.
  const isNew = params.has("welcome");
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
    <AuthLayout title={isNew ? "Choose your password" : "Set a new password"} description={isNew ? "Then sign in with your email address and this password." : undefined} footer={<Link to="/login" className="text-brand-600 hover:underline">Back to sign in</Link>}>
        {!token && (
          <Alert variant="warning" title="Missing reset token">
            This link looks incomplete. Please use the link from your email.
          </Alert>
        )}
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {error && <Alert variant="danger">{error}</Alert>}
          <PasswordInput
            label={isNew ? "Password" : "New password"}
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" loading={loading} disabled={!token} className="w-full">
            {isNew ? "Save it" : "Reset password"}
          </Button>
        </form>
    </AuthLayout>
  );
}
