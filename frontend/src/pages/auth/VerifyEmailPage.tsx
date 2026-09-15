import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { friendlyErrorMessage } from "@/utils/apiError";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"verifying" | "success" | "error">(token ? "verifying" : "error");
  const [error, setError] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [resendSent, setResendSent] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
    authApi
      .verifyEmail(token)
      .then(() => setStatus("success"))
      .catch((err) => {
        setStatus("error");
        setError(friendlyErrorMessage(err));
      });
  }, [token]);

  const onResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResending(true);
    try {
      await authApi.resendVerification(resendEmail);
      setResendSent(true);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  if (status === "verifying") return <FullPageSpinner />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        {status === "success" ? (
          <>
            <h1 className="text-lg font-semibold text-slate-900">Email verified</h1>
            <p className="mt-2 text-sm text-slate-500">Your email address has been verified. You can now sign in.</p>
            <Link to="/login">
              <Button className="mt-4 w-full">Sign in</Button>
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold text-slate-900">{token ? "Couldn't verify your email" : "Missing verification link"}</h1>
            {error && (
              <div className="mt-2 text-left">
                <Alert variant="danger">{error}</Alert>
              </div>
            )}
            <p className="mt-3 text-sm text-slate-500">{token ? "The link may have expired. Request a new one below." : "Enter your email to receive a new verification link."}</p>
            {resendSent ? (
              <Alert variant="success">A new verification email has been sent, if that address is registered.</Alert>
            ) : (
              <form onSubmit={onResend} className="mt-4 flex flex-col gap-3 text-left">
                <Input label="Email" type="email" required value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} />
                <Button type="submit" loading={resending} className="w-full">Resend verification email</Button>
              </form>
            )}
            <Link to="/login" className="mt-4 block text-sm text-brand-600 hover:underline">Back to login</Link>
          </>
        )}
      </div>
    </div>
  );
}
