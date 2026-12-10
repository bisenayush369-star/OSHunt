"use client";

import {
  Search,
  Brain,
  TrendingUp,
  Target,
  Telescope,
  Compass,
  Filter,
  Bookmark,
  LayoutDashboard,
  Gauge,
  BookOpen,
  Settings,
  Info,
  Star,
  CreditCard,
  Mail,
  HelpCircle,
  Cog,
  Coffee,
} from "lucide-react";

export type NavIconComponent = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
  size?: number | string;
  "aria-hidden"?: boolean | "true";
}>;

export const NAV_ICONS: Record<string, NavIconComponent> = {
  search: Search,
  trending: TrendingUp,
  target: Target,
  lens: Telescope,
  gauge: Gauge,
  book: BookOpen,
  brain: Brain,
  "trending-up": TrendingUp,
  compass: Compass,
  filter: Filter,
  bookmark: Bookmark,
  "layout-dashboard": LayoutDashboard,
  settings: Settings,
  info: Info,
  star: Star,
  "credit-card": CreditCard,
  mail: Mail,
  "help-circle": HelpCircle,
  cog: Cog,
  coffee: Coffee,
};

export function getNavIcon(icon: string): NavIconComponent {
  return NAV_ICONS[icon] ?? Search;
}