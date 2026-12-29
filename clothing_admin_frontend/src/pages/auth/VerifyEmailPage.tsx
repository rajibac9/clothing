import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { friendlyErrorMessage } from "@/utils/apiError";

import { AuthLayout } from "./AuthLayout";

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

  if (status === "success") {
    return (
      <AuthLayout title="Email verified" description="You can sign in now.">
        <Link to="/login" className="flex h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-on-primary hover:bg-primary-hover">
          Sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={token ? "Couldn't verify your email" : "Verify your email"}
      description={token ? "The link may be too old. Ask for a new one." : "Enter your email and we'll send you a new link."}
      footer={<Link to="/login" className="text-brand-600 hover:underline">Back to sign in</Link>}
    >
      {resendSent ? (
        <Alert variant="success">If that address is registered, a new link is on its way.</Alert>
      ) : (
        <form onSubmit={onResend} className="flex flex-col gap-4">
          {error && <Alert variant="danger">{error}</Alert>}
          <Input label="Email" type="email" required value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} />
          <Button type="submit" loading={resending} className="w-full">
            Send a new link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
