"use client";

import {
  adminItems,
  type NavGroup,
  navGroups,
  settingsItems,
} from "@/components/app/nav-config";
import { useSession } from "@/lib/auth-client";

function isAdmin(role: string | null | undefined) {
  return (role ?? "").split(",").some((part) => part.trim() === "admin");
}

export function useIsAdmin() {
  const { data } = useSession();
  return isAdmin(data?.user.role);
}

export function useNavGroups(): NavGroup[] {
  return navGroups;
}

/** Every page the signed-in user may jump to. Admin pages appear once the
 * session has loaded and says so; the pages enforce access server-side. */
export function useNavItems() {
  const admin = useIsAdmin();
  return [
    ...navGroups.flatMap((group) => group.items),
    ...settingsItems,
    ...(admin ? adminItems : []),
  ];
}
