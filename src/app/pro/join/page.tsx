import { redirect } from "next/navigation";

/** L'ancienne demande de démonstration n'était transmise à personne : on mène à la vraie inscription. */
export default function ProJoinPage() {
  redirect("/register?role=pro");
}
