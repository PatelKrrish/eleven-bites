"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function StaffLogout() {
  const router = useRouter();
  async function logout() {
    // Clear guest admin cookie
    document.cookie = "guest_admin=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    try {
      await createClient().auth.signOut();
    } catch (err) {
      console.error("Sign out error:", err);
    }
    router.push("/staff/login");
    router.refresh();
  }
  return <button className="staff-logout" onClick={logout}><LogOut size={16} /> Sign out</button>;
}
