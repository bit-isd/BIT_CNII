import {
  Activity, BookOpen, Building2, ClipboardList, Cpu, Flag, GraduationCap, Handshake, Home, Landmark, Lock, Network, Newspaper,
  Radar, RadioTower, Server, ShieldCheck, Siren, Users, Wifi, type LucideIcon,
} from 'lucide-react';

/** Icons that administrators may reference by name in landing-page content. */
export const ICONS: Record<string, LucideIcon> = {
  Activity, BookOpen, Building2, ClipboardList, Cpu, Flag, GraduationCap, Handshake, Home, Landmark, Lock, Network, Newspaper,
  Radar, RadioTower, Server, ShieldCheck, Siren, Users, Wifi,
};

export const ICON_NAMES = Object.keys(ICONS).sort();

export function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? ShieldCheck;
  return <Icon className={className} aria-hidden />;
}
