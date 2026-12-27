import React from "react";
import { SettingsSidebar } from "@/components/pro-dashboard/settings/settings-sidebar";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Sidebar Paramètres */}
      <SettingsSidebar />

      {/* Contenu de la sous-page Paramètres */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto custom-scrollbar bg-neutral-50/50">
        {children}
      </div>
    </div>
  );
}
