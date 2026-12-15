import palettes from "./materialPalettes.mjs";

const glass = {
  glassClear: { palette: "lagoon", opacity: [0.40, 0.67], blur: 7, saturation: 0.9, gloss: [0.30, 0.16], edge: [0.9, 0.28] },
  glassSilk: { palette: "lagoon", opacity: [0.81, 0.88], blur: 25, saturation: 0.82, gloss: [0.12, 0.06], edge: [0.56, 0.15] },
  glassPrism: { palette: "lagoon", opacity: [0.54, 0.75], blur: 15, saturation: 0.92, gloss: [0.52, 0.26], edge: [0.94, 0.35] },
  glassFrost: { palette: "lagoon", opacity: [0.62, 0.8], blur: 14, saturation: 0.86, gloss: [0.34, 0.11], edge: [0.84, 0.18] },
  glassDusk: { palette: "iris", opacity: [0.62, 0.8], blur: 14, saturation: 0.86, gloss: [0.34, 0.11], edge: [0.84, 0.18] },
};
const paper = {
  white: {
    light: { canvas: "#ffffff", floor: "#ffffff", surface: "#f4f5f6", raised: "#e9ebee", ink: "#24292f",
      muted: "#4d5663", line: "#d0d5dd", primary: "#475b73", onPrimary: "#ffffff" },
    dark: { canvas: "#191b1f", floor: "#16181c", surface: "#24282e", raised: "#30363d", ink: "#eef0f3",
      muted: "#bcc5d0", line: "#49515d", primary: "#bacde4", onPrimary: "#26384c" },
  },
  paper: {
    light: { canvas: "#f3e7d0", floor: "#fff9ed", surface: "#faf0dd", raised: "#e9d9ba", ink: "#352a1b",
      muted: "#5d4e39", line: "#d7cab4", primary: "#745125", onPrimary: "#ffffff" },
    dark: { canvas: "#27221b", floor: "#241d15", surface: "#342a1e", raised: "#413322", ink: "#f7ebd5",
      muted: "#d5c3a8", line: "#6f5b43", primary: "#eac084", onPrimary: "#382308" },
  },
  slate: {
    light: { canvas: "#e9edf1", floor: "#fafbfd", surface: "#eef1f5", raised: "#dde4ec", ink: "#252e3b",
      muted: "#485668", line: "#c1cbd7", primary: "#415c79", onPrimary: "#ffffff" },
    dark: { canvas: "#20252e", floor: "#1b2028", surface: "#2b3340", raised: "#384455", ink: "#eaf0f8",
      muted: "#b8c7d9", line: "#526478", primary: "#b1d3f7", onPrimary: "#203b57" },
  },
};

export const backgroundGroups = [
  { id: "modern", sections: [
    { id: "m3e", names: Object.keys(palettes) },
    { id: "glass", names: Object.keys(glass) },
  ] },
  { id: "traditional", sections: [
    { id: "flat", names: ["classic", ...Object.keys(paper)] },
  ] },
];

export const backgroundNames = backgroundGroups.flatMap((group) =>
  group.sections.flatMap((section) => section.names)
);

export function getBackgroundName(value) {
  return backgroundNames.includes(value) ? value : "classic";
}

export function getBackgroundFamily(value) {
  const name = getBackgroundName(value);
  return backgroundGroups.flatMap((group) => group.sections).find((section) => section.names.includes(name)).id;
}

function mutedColor(hex, amount) {
  const linear = hex.slice(1).match(/../g).map((part) => {
    const value = parseInt(part, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  // Blend toward a gray of the same luminance to quiet colors without flattening contrast.
  const gray = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return "#" + linear.map((channel) => {
    const value = gray + (channel - gray) * amount;
    const srgb = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
    return Math.round(255 * srgb).toString(16).padStart(2, "0");
  }).join("");
}

export function backgroundTokens(value, darkMode = false) {
  const name = getBackgroundName(value);
  if (name === "classic") return {};
  const mode = darkMode ? "dark" : "light";
  const material = glass[name];
  const source = palettes[name] || (material && palettes[material.palette]) || paper[name];
  const amount = material ? 0.38 : (paper[name] ? 0.72 : 0.55);
  const roles = source.retainAccent ? source[mode] : Object.fromEntries(
    Object.entries(source[mode]).map(([role, value]) => [role, mutedColor(value, amount)])
  );
  const tokens = Object.fromEntries(
    Object.entries(roles).map(([role, color]) => ["--week-" + role, color])
  );
  if (material) {
    const rgba = (hex, alpha) => {
      const rgb = hex.slice(1).match(/../g).map((pair) => parseInt(pair, 16));
      return "rgba(" + rgb.join(", ") + ", " + alpha + ")";
    };
    const index = darkMode ? 1 : 0;
    tokens["--glass-surface"] = rgba(roles.surface, material.opacity[index]);
    tokens["--glass-content"] = rgba(roles.surface, darkMode ? 0.95 : 0.93);
    tokens["--glass-edge"] = rgba("#ffffff", material.edge[index]);
    tokens["--glass-reflection"] = rgba("#ffffff", material.gloss[index]);
    tokens["--glass-shadow"] = darkMode ? "rgba(0, 0, 0, 0.30)" : "rgba(34, 48, 76, 0.12)";
    tokens["--glass-filter"] = "blur(" + material.blur + "px) saturate(" + material.saturation + ")";
  }
  return tokens;
}
