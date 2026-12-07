import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth-forms";
import { env } from "@/lib/env";

export const metadata = { title: "Create account — Job Engineer" };

export default function RegisterPage() {
  if (!env.allowRegistration) redirect("/login");
  return <RegisterForm />;
}
