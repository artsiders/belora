import React from "react";
import { AdminLayoutShell } from "@/components/admin/admin-layout-shell";

export const metadata = {
  title: "Super-Admin Plateforme - Prestalinea",
  description: "Portail d'administration centrale de la marketplace Prestalinea.",
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminLayoutShell>{children}</AdminLayoutShell>;
}
