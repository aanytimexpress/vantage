import {
  Activity,
  Briefcase,
  LayoutTemplate,
  Package,
  PenTool,
  Puzzle,
  Video,
  Clock3,
  Contrast,
  FileArchive,
  FileBarChart,
  Image,
  Minimize2,
  Palette,
  Pipette,
  RefreshCcw,
  Scaling,
  Tags,
  Type,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

// Registry icons are names; this maps them to components. Add new icons here.
const icons: Record<string, LucideIcon> = {
  Activity,
  Briefcase,
  LayoutTemplate,
  Package,
  PenTool,
  Puzzle,
  Video,
  Clock3,
  Contrast,
  FileArchive,
  FileBarChart,
  Image,
  Minimize2,
  Palette,
  Pipette,
  RefreshCcw,
  Scaling,
  Tags,
  Type,
  Users,
  Wrench,
  Zap,
};
export default function ToolIcon({
  name,
  size = 18,
}: {
  name: string;
  size?: number;
}) {
  const Icon = icons[name] ?? Wrench;
  return <Icon size={size} aria-hidden="true" />;
}
