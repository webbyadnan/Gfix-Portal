import {
  Code,
  Terminal,
  Palette,
  TrendingUp,
  Megaphone,
  LifeBuoy,
  Users,
  PieChart,
  Briefcase,
  Building,
  Heart,
  Headset,
  Hash,
  GraduationCap,
  Rocket,
  BookOpen,
  UserPlus
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface DepartmentIconProps {
  name: string;
  size?: number;
  className?: string;
}

export default function DepartmentIcon({ name, size = 16, className = '' }: DepartmentIconProps) {
  const normalizedName = name.toLowerCase();

  let Icon: LucideIcon = Hash;

  // Specific department names (check before broad keyword matches)
  if (normalizedName.includes('mentor')) {
    Icon = GraduationCap;
  } else if (normalizedName.includes('career')) {
    Icon = Rocket;
  } else if (normalizedName.includes('training')) {
    Icon = BookOpen;
  } else if (normalizedName.includes('new joiner') || normalizedName.includes('onboard')) {
    Icon = UserPlus;
  } else if (normalizedName.includes('dev') || normalizedName.includes('engineering') || normalizedName.includes('code') || normalizedName.includes('tech')) {
    Icon = Code;
  } else if (normalizedName.includes('design') || normalizedName.includes('creative')) {
    Icon = Palette;
  } else if (normalizedName.includes('market') || normalizedName.includes('seo')) {
    Icon = Megaphone;
  } else if (normalizedName.includes('sale')) {
    Icon = TrendingUp;
  } else if (normalizedName.includes('support') || normalizedName.includes('customer')) {
    Icon = Headset;
  } else if (normalizedName.includes('hr') || normalizedName.includes('human resource')) {
    Icon = Users;
  } else if (normalizedName.includes('finance') || normalizedName.includes('account')) {
    Icon = PieChart;
  } else if (normalizedName.includes('admin') || normalizedName.includes('manage') || normalizedName.includes('executive')) {
    Icon = Briefcase;
  } else if (normalizedName.includes('health') || normalizedName.includes('care')) {
    Icon = Heart;
  } else if (normalizedName.includes('operation')) {
    Icon = Building;
  }

  return <Icon size={size} className={className} />;
}
