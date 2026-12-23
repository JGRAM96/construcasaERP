import { redirect } from "next/navigation";

/** La invitación se acepta sola al entrar con el correo invitado. */
export default function AcceptInvitePage() {
  redirect("/dashboard");
}
