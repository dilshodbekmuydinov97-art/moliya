import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser, hasAnyUser } from "@/lib/auth";
import { loginAction } from "@/app/actions";
import { AuthForm, AuthShell } from "@/components/auth-form";

export default async function LoginPage() {
  await connection();
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getCurrentUser()) redirect("/");
  return (
    <AuthShell title="Tizimga kirish" subtitle="Login va parolingizni kiriting.">
      <AuthForm
        action={loginAction}
        submitLabel="Kirish"
        fields={[
          { name: "username", label: "Login", autoComplete: "username" },
          { name: "password", label: "Parol", type: "password", autoComplete: "current-password" },
        ]}
      />
    </AuthShell>
  );
}
