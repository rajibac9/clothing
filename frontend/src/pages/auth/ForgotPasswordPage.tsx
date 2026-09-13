import { useState } from "react";
import { Link } from "react-router-dom";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { friendlyErrorMessage } from "@/utils/apiError";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Reset your password</h1>
        <p className="mt-1 text-sm text-slate-500">We'll email you a link to reset it.</p>

        {sent ? (
          <Alert variant="success" title="Check your email">
            If an account exists for {email}, a reset link is on its way.
          </Alert>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
            {error && <Alert variant="danger">{error}</Alert>}
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" loading={loading} className="w-full">
              Send reset link
            </Button>
          </form>
        )}
        <Link to="/login" className="mt-4 block text-center text-sm text-brand-600 hover:underline">
          Back to login
        </Link>
      </div>
    </div>
  );
}
