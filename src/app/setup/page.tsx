import { connection } from "next/server";
import { redirect } from "next/navigation";
import { hasAnyUser } from "@/lib/auth";
import { setupAction } from "@/app/actions";
import { AuthForm, AuthShell } from "@/components/auth-form";

export default async function SetupPage() {
  await connection();
  if (await hasAnyUser()) redirect("/login");
  return (
    <AuthShell
      title="Birinchi sozlash"
      subtitle="Tizimga birinchi marta kiryapsiz. O'zingiz uchun akkaunt yarating. Sherigingizni keyin Sozlamalar bo'limidan qo'shasiz."
    >
      <AuthForm
        action={setupAction}
        submitLabel="Akkaunt yaratish"
        fields={[
          { name: "name", label: "Ismingiz", autoComplete: "name", placeholder: "Masalan: Aziz" },
          { name: "username", label: "Login", autoComplete: "username", placeholder: "masalan: aziz" },
          { name: "password", label: "Parol (kamida 6 belgi)", type: "password", autoComplete: "new-password" },
        ]}
      />
    </AuthShell>
  );
}
