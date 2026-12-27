import { Activity } from '@/components/icons/Activity'
import { Briefcase } from '@/components/icons/Briefcase'
import { LayoutTemplate } from '@/components/icons/LayoutTemplate'
import { Package } from '@/components/icons/Package'
import { PenTool } from '@/components/icons/PenTool'
import { Puzzle } from '@/components/icons/Puzzle'
import { Video } from '@/components/icons/Video'
import { Clock3 } from '@/components/icons/Clock3'
import { Contrast } from '@/components/icons/Contrast'
import { FileArchive } from '@/components/icons/FileArchive'
import { FileBarChart } from '@/components/icons/FileBarChart'
import { FileCode2 } from '@/components/icons/FileCode2'
import { Image } from '@/components/icons/Image'
import { Minimize2 } from '@/components/icons/Minimize2'
import { Palette } from '@/components/icons/Palette'
import { Pipette } from '@/components/icons/Pipette'
import { RefreshCcw } from '@/components/icons/RefreshCcw'
import { Scaling } from '@/components/icons/Scaling'
import { Tags } from '@/components/icons/Tags'
import { Type } from '@/components/icons/Type'
import { Users } from '@/components/icons/Users'
import { Wrench } from '@/components/icons/Wrench'
import { Zap } from '@/components/icons/Zap'
import type { LucideIcon } from '@/components/icons/make'

// Registry icons are names; this maps them to components. Add new icons here.
const icons: Record<string, LucideIcon> = { Activity, Briefcase, LayoutTemplate, Package, PenTool, Puzzle, Video, Clock3, Contrast, FileArchive, FileBarChart, FileCode2, Image, Minimize2, Palette, Pipette, RefreshCcw, Scaling, Tags, Type, Users, Wrench, Zap }
export default function ToolIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = icons[name] ?? Wrench
  return <Icon size={size} aria-hidden="true" />
}
