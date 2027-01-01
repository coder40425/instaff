import {
  Briefcase,
  Stethoscope,
  Home,
  Users,
  Car,
  ShieldCheck,
  Building2,
  Headset,
  Laptop,
  Wrench,
  ChefHat,
  Baby,
  Sparkles,
  Zap,
  Droplets,
  Hammer,
  Scissors,
  Truck,
  HeartPulse,
  GraduationCap,
  Sprout,
  Paintbrush,
  type LucideIcon,
} from 'lucide-react';

const ICON_RULES: Array<{ keywords: string[]; icon: LucideIcon }> = [
  { keywords: ['health', 'medical', 'nurse', 'doctor', 'hospital', 'care'], icon: Stethoscope },
  { keywords: ['elder', 'patient', 'caretaker', 'physio'], icon: HeartPulse },
  { keywords: ['domestic', 'household', 'maid', 'housekeeping', 'clean'], icon: Home },
  { keywords: ['estate', 'couple'], icon: Users },
  { keywords: ['cook', 'chef', 'kitchen', 'food'], icon: ChefHat },
  { keywords: ['baby', 'nanny', 'child', 'japa'], icon: Baby },
  { keywords: ['driver', 'chauffeur', 'cab', 'valet'], icon: Car },
  { keywords: ['delivery', 'logistics', 'truck', 'courier', 'transport'], icon: Truck },
  { keywords: ['security', 'guard', 'watchman', 'bouncer'], icon: ShieldCheck },
  { keywords: ['office', 'support', 'admin', 'peon', 'clerk'], icon: Building2 },
  { keywords: ['bpo', 'call centre', 'call center', 'tele', 'customer'], icon: Headset },
  { keywords: ['business', 'corporate', 'finance', 'account', 'hr'], icon: Briefcase },
  { keywords: ['it', 'software', 'tech', 'developer', 'computer', 'data'], icon: Laptop },
  { keywords: ['technical', 'mechanic', 'repair', 'technician', 'ac ', 'appliance'], icon: Wrench },
  { keywords: ['electric', 'wireman'], icon: Zap },
  { keywords: ['plumb', 'water', 'pipe'], icon: Droplets },
  { keywords: ['carpenter', 'wood', 'construct', 'mason', 'labour', 'labor'], icon: Hammer },
  { keywords: ['paint', 'polish'], icon: Paintbrush },
  { keywords: ['garden', 'malis', 'mali', 'farm', 'agri'], icon: Sprout },
  { keywords: ['salon', 'beauty', 'barber', 'tailor', 'spa'], icon: Scissors },
  { keywords: ['tutor', 'teach', 'education', 'school'], icon: GraduationCap },
  { keywords: ['event', 'hospitality', 'hotel', 'waiter', 'steward'], icon: Sparkles },
];

export function getCategoryIcon(name: string): LucideIcon {
  const normalized = (name || '').toLowerCase();
  const match = ICON_RULES.find((rule) =>
    rule.keywords.some((kw) => normalized.includes(kw))
  );
  return match ? match.icon : Briefcase;
}