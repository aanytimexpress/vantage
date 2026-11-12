// The tool registry. Add a tool here and it shows up in the menu, the tools page and the admin
// tools page automatically. Admins can change status, name and description without a deploy.
export type ToolStatus = "active" | "coming_soon" | "maintenance" | "hidden";
export type Access = "public" | "user" | "admin";
export type Tool = {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  route: string;
  status: ToolStatus;
  access: Access;
  version: string;
  createdAt: string;
  updatedAt: string;
};
export type Category = {
  id: string;
  name: string;
  icon: string;
  description: string;
};

export const CATEGORIES: Category[] = [
  {
    id: "work",
    name: "Work Management",
    icon: "Briefcase",
    description: "Team hours from Discord reports.",
  },
  {
    id: "image",
    name: "Image Tools",
    icon: "Image",
    description: "Edit and convert images in your browser.",
  },
  {
    id: "design",
    name: "Design",
    icon: "Palette",
    description: "Helpers for everyday design work.",
  },
  {
    id: "file",
    name: "File Tools",
    icon: "FileArchive",
    description: "Convert and unpack files.",
  },
  {
    id: "stock",
    name: "Stock Contributor Tools",
    icon: "Tags",
    description: "Prepare your designs for stock sites.",
  },
  {
    id: "productivity",
    name: "Productivity",
    icon: "Zap",
    description: "Small tools that save time.",
  },
  {
    id: "utilities",
    name: "Utilities",
    icon: "Wrench",
    description: "Everything else.",
  },
];

export const TOOLS: Tool[] = [
  {
    id: "team-hours",
    name: "Team Hours",
    description:
      "Everyone’s monthly office hours, read from the Discord report channel.",
    category: "work",
    icon: "Users",
    route: "/work-hours",
    status: "active",
    access: "public",
    version: "1.4",
    createdAt: "2026-10-20",
    updatedAt: "2026-11-01",
  },
  {
    id: "my-hours",
    name: "My Work Hours",
    description: "Your own hours, days worked and reports that need review.",
    category: "work",
    icon: "Clock3",
    route: "/my-hours",
    status: "active",
    access: "user",
    version: "1.0",
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
  },
  {
    id: "activity-history",
    name: "Activity History",
    description: "Who scanned, fixed or changed what, and when.",
    category: "work",
    icon: "Activity",
    route: "/admin#activity",
    status: "active",
    access: "admin",
    version: "1.0",
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
  },
  {
    id: "monthly-reports",
    name: "Monthly Reports",
    description: "Printable monthly reports for the whole team.",
    category: "work",
    icon: "FileBarChart",
    route: "/work-hours/reports",
    status: "active",
    access: "admin",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "black-and-white-converter",
    name: "Batch Black & White Converter",
    description:
      "Turn many images black and white at once and download them as one ZIP.",
    category: "image",
    icon: "Contrast",
    route: "/tools/black-and-white-converter",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
  },
  {
    id: "image-resizer",
    name: "Image Resizer",
    description: "Resize many images to the same width or height.",
    category: "image",
    icon: "Scaling",
    route: "/tools/image-resizer",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "image-compressor",
    name: "Image Compressor",
    description: "Make images smaller without visible quality loss.",
    category: "image",
    icon: "Minimize2",
    route: "/tools/image-compressor",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "image-format-converter",
    name: "Image Format Converter",
    description: "Switch images between JPG, PNG and WebP.",
    category: "image",
    icon: "RefreshCcw",
    route: "/tools/image-format-converter",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "color-tools",
    name: "Color Tools",
    description: "Pick, convert and build color palettes.",
    category: "design",
    icon: "Pipette",
    route: "/tools/color-tools",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "typography-tools",
    name: "Typography Tools",
    description: "Type scales and font pairing helpers.",
    category: "design",
    icon: "Type",
    route: "/tools/typography-tools",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
  {
    id: "adobe-stock-metadata-generator",
    name: "Adobe Stock Metadata Generator",
    description:
      "AI writes Adobe Stock titles and up to 49 keywords for your design templates.",
    category: "stock",
    icon: "Tags",
    route: "/tools/adobe-stock-metadata-generator",
    status: "active",
    access: "user",
    version: "1.0",
    createdAt: "2026-11-03",
    updatedAt: "2026-11-03",
  },
  {
    id: "zip-extractor",
    name: "ZIP Extractor",
    description: "Open ZIP files in your browser and save what’s inside.",
    category: "file",
    icon: "FileArchive",
    route: "/tools/zip-extractor",
    status: "active",
    access: "public",
    version: "1.0",
    createdAt: "2026-11-02",
    updatedAt: "2026-11-02",
  },
];

export type ToolOverride = Partial<
  Pick<Tool, "status" | "name" | "description">
>;
export const STATUSES: ToolStatus[] = [
  "active",
  "coming_soon",
  "maintenance",
  "hidden",
];

export function mergeTools(overrides: Record<string, ToolOverride>): Tool[] {
  return TOOLS.map((tool) => {
    const o = overrides[tool.id] ?? {};
    return {
      ...tool,
      status: o.status && STATUSES.includes(o.status) ? o.status : tool.status,
      name: o.name?.trim() || tool.name,
      description: o.description?.trim() || tool.description,
    };
  });
}

// Who may see a tool in menus. Hidden tools only show to admins (so they can turn them back on).
export function canSee(tool: Tool, role: string | null) {
  const admin = role === "admin" || role === "super_admin";
  if (tool.status === "hidden") return false;
  if (tool.access === "admin") return admin;
  return true;
}
