import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";

import { authApi } from "@/api/services/auth";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";

const schema = z.object({
  first_name: z.string().min(1, "First name is required."),
  last_name: z.string().min(1, "Last name is required."),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});
type FormValues = z.infer<typeof schema>;

/**
 * Account registration only (POST /auth/register/) -- creating the
 * User row. Business/tenant creation is deliberately NOT part of this
 * flow: apps.tenants.views.TenantViewSet.create requires
 * IsSuperAdmin (Phase 02 spec section 26 -- "self-service business
 * signup is explicitly out of scope," a platform operation, not
 * something this UI can offer without inventing a capability the
 * backend doesn't have). A newly registered user verifies their email,
 * then signs in and lands on AppShell's own "no business found" state
 * until a platform admin adds them to a tenant -- never a fabricated
 * "Create Business" wizard with nothing behind it.
 */
export function RegisterPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await authApi.register(values);
      setSubmittedEmail(values.email);
    } catch (err) {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) setServerError(friendlyErrorMessage(err));
    }
  };

  if (submittedEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">Check your email</h1>
          <p className="mt-2 text-sm text-slate-500">
            We sent a verification link to <span className="font-medium text-slate-700">{submittedEmail}</span>. Verify your address, then sign in.
          </p>
          <Button className="mt-4 w-full" variant="outline" onClick={() => navigate("/login")}>Back to login</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-slate-900">ERPFORNEPAL</h1>
          <p className="mt-1 text-sm text-slate-500">Create your account.</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          {serverError && <Alert variant="danger" title="Couldn't create your account">{serverError}</Alert>}
          <div className="grid grid-cols-2 gap-3">
            <Input label="First Name" required error={errors.first_name?.message} {...register("first_name")} />
            <Input label="Last Name" required error={errors.last_name?.message} {...register("last_name")} />
          </div>
          <Input label="Email" type="email" autoComplete="email" required error={errors.email?.message} {...register("email")} />
          <Input label="Password" type="password" autoComplete="new-password" required hint="At least 8 characters" error={errors.password?.message} {...register("password")} />
          <Button type="submit" loading={isSubmitting} className="w-full">Create Account</Button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          Already have an account? <Link to="/login" className="text-brand-600 hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
