import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";

import { useAuth } from "@/auth/AuthContext";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { friendlyErrorMessage } from "@/utils/apiError";

import { AuthLayout } from "./AuthLayout";

const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  // Back to the page they were on, with its search and filters.
  const from = (location.state as { from?: Location } | null)?.from;
  const next = from ? `${from.pathname}${from.search}` : "/app/dashboard";
  if (status === "authenticated") return <Navigate to={next} replace />;

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await login(values);
      navigate(next, { replace: true });
    } catch (err) {
      setServerError(friendlyErrorMessage(err));
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      description="Your shop, its orders and its stock."
      footer={
        <>
          New here? <Link to="/register" className="text-brand-600 hover:underline">Create an account</Link>
        </>
      }
    >
      {status === "unreachable" && (
        <div className="mb-4">
          <Alert variant="warning" title="Can't reach the server">Check the internet, then try again.</Alert>
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        {serverError && (
          <Alert variant="danger" title="Couldn't sign you in">
            {serverError}
          </Alert>
        )}
        <Input label="Email" type="email" autoComplete="email" autoFocus required error={errors.email?.message} {...register("email")} />
        <Input label="Password" type="password" autoComplete="current-password" required error={errors.password?.message} {...register("password")} />
        <Button type="submit" loading={isSubmitting} className="mt-1 h-10 w-full">
          Sign in
        </Button>
        <Link to="/forgot-password" className="text-sm text-brand-600 hover:underline">
          Forgot password?
        </Link>
      </form>
    </AuthLayout>
  );
}
