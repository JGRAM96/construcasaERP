import { redirect } from "next/navigation";

/** El acceso lo hace Cloudflare Access; no hay pantalla de contraseña. */
export default function LoginPage() {
  redirect("/dashboard");
}
