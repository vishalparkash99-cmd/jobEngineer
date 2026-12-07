export const THEME_IDS = [
  "modern-light",
  "midnight-teal",
  "dark-professional",
  "green-aurora",
  "blue-gradient",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export type ThemeDefinition = {
  id: ThemeId;
  name: string;
  description: string;
  default?: boolean;
  preview: {
    bg: string;
    surface: string;
    accent: string;
    accent2: string;
    text: string;
  };
};

export const THEMES: ThemeDefinition[] = [
  {
    id: "modern-light",
    name: "Modern Light",
    description: "Clean, premium, professional dashboard.",
    default: true,
    preview: {
      bg: "#F7F8FB",
      surface: "#FFFFFF",
      accent: "#0F766E",
      accent2: "#5EEAD4",
      text: "#111827",
    },
  },
  {
    id: "midnight-teal",
    name: "Midnight Teal",
    description: "Inspired by the original Job Engineer branding.",
    preview: {
      bg: "#0B1220",
      surface: "#111A2E",
      accent: "#14B8A6",
      accent2: "#22D3EE",
      text: "#EAF2FF",
    },
  },
  {
    id: "dark-professional",
    name: "Dark Professional",
    description: "Premium dark SaaS appearance.",
    preview: {
      bg: "#0A1020",
      surface: "#121A2D",
      accent: "#3B82F6",
      accent2: "#8B5CF6",
      text: "#EDF2FF",
    },
  },
  {
    id: "green-aurora",
    name: "Green Aurora",
    description: "Modern AI-oriented visual appearance.",
    preview: {
      bg: "#081411",
      surface: "#10211B",
      accent: "#10B981",
      accent2: "#86EFAC",
      text: "#ECFDF5",
    },
  },
  {
    id: "blue-gradient",
    name: "Blue Gradient",
    description: "Bold, modern technology aesthetic.",
    preview: {
      bg: "#0D1024",
      surface: "#161A36",
      accent: "#4F7CFF",
      accent2: "#8B5CF6",
      text: "#EEF2FF",
    },
  },
];

export const DEFAULT_THEME: ThemeId = "modern-light";

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

export function normalizeTheme(value: unknown): ThemeId {
  return isThemeId(value) ? value : DEFAULT_THEME;
}

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export const THEME_STORAGE_KEY = "job-engineer-theme";
