import type { ReactNode } from "react";
import type { UserRole } from "@/lib/roles";

export type RouterConfigType = "item" | "group" | "collapse" | "divider";

export interface RouterConfigData {
  id: string;
  title: string;
  messageId?: string;
  icon?: ReactNode;
  type: RouterConfigType;
  url?: string;
  /** Omitting means accessible to any authenticated user. */
  permittedRole?: UserRole | readonly UserRole[];
  children?: RouterConfigData[];
  exact?: boolean;
  count?: number;
}
