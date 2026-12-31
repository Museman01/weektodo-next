import palettes from "./materialPalettes.mjs";

// The original four glass finishes should read as different materials, not
// four slight variations of the same grey-blue palette. Keep the existing
// names and controls; only the tint, clarity and subtle wash differ.
const glass = {
  glassClear: { palette: "graphite", opacity: [0.40, 0.57], blur: 7, saturation: 0.9, gloss: [0.24, 0.14], edge: [0.9, 0.28], chroma: 0.36,
    tones: {
      light: { canvas: "#f6fafc", floor: "#ffffff", surface: "#f5f8fa", raised: "#e6eef2", highest: "#dce7ec", primary: "#405b6c", onPrimary: "#ffffff" },
      dark: { canvas: "#182229", floor: "#111a20", surface: "#2a3a44", raised: "#34434b", highest: "#414f57", primary: "#d3e3eb", onPrimary: "#263b46" },
    } },
  glassSilk: { palette: "walnut", opacity: [0.76, 0.85], blur: 25, saturation: 0.82, gloss: [0.12, 0.06], edge: [0.56, 0.15], chroma: 0.48, coat: "silk",
    tones: {
      light: { canvas: "#f4eee8", floor: "#faf5ef", surface: "#eee5dd", raised: "#e8ddd5", highest: "#e1d5cb" },
      dark: { canvas: "#28231f", floor: "#211d1a", surface: "#3e3530", raised: "#493e37", highest: "#544941" },
    } },
  glassPrism: { palette: "mintRose", opacity: [0.52, 0.65], blur: 15, saturation: 0.92, gloss: [0.42, 0.23], edge: [0.94, 0.35], chroma: 0.65, coat: "prism",
    tones: {
      light: { canvas: "#f5f1f9", floor: "#fbf8fe", surface: "#eae5f2", raised: "#e3deef", highest: "#d9d3e9" },
      dark: { canvas: "#222330", floor: "#191b27", surface: "#343244", raised: "#403d52", highest: "#4b4860" },
    } },
  glassFrost: { palette: "electricBlue", opacity: [0.62, 0.78], blur: 14, saturation: 0.86, gloss: [0.27, 0.11], edge: [0.84, 0.18], chroma: 0.78, coat: "frost", edgeColor: ["#edf7ff", "#aad4ff"],
    tones: {
      light: { canvas: "#e7f1ff", floor: "#f4f9ff", surface: "#dceaff", raised: "#d0e3fc", highest: "#c9ddf6" },
      dark: { canvas: "#102139", floor: "#0c1a2e", surface: "#1e3852", raised: "#284260", highest: "#344f6d" },
    } },
  glassDusk: { palette: "iris", opacity: [0.62, 0.8], blur: 14, saturation: 0.86, gloss: [0.34, 0.11], edge: [0.84, 0.18] },
  glassPearl: { palette: "material", opacity: [0.71, 0.81], blur: 19, saturation: 1.04, gloss: [0.47, 0.19], edge: [0.91, 0.31], chroma: 0.52, coat: "pearl" },
  glassJade: { palette: "pineFog", opacity: [0.47, 0.72], blur: 10, saturation: 1.10, gloss: [0.32, 0.13], edge: [0.84, 0.26], chroma: 0.76, coat: "jade", edgeColor: ["#eafff4", "#b7ebd6"] },
  glassAmber: { palette: "brass", opacity: [0.58, 0.79], blur: 12, saturation: 1.12, gloss: [0.43, 0.18], edge: [0.86, 0.30], chroma: 0.72, coat: "amber", edgeColor: ["#fff4d4", "#ffd794"] },
  glassSmoke: { palette: "graphite", opacity: [0.85, 0.91], blur: 28, saturation: 0.62, gloss: [0.09, 0.065], edge: [0.42, 0.16], chroma: 0.18, coat: "smoke" },
  glassRose: { palette: "rosewood", opacity: [0.65, 0.83], blur: 21, saturation: 1.02, gloss: [0.28, 0.12], edge: [0.80, 0.24], chroma: 0.70, coat: "rose", edgeColor: ["#fff0f5", "#f5bdcd"] },
};
const paper = {
  white: {
    light: { canvas: "#ffffff", floor: "#ffffff", surface: "#f4f5f6", raised: "#e9ebee", ink: "#24292f",
      muted: "#4d5663", line: "#d0d5dd", primary: "#475b73", onPrimary: "#ffffff" },
    dark: { canvas: "#000000", floor: "#16181c", surface: "#24282e", raised: "#30363d", ink: "#eef0f3",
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

// Graphite remains neutral, but quiet dark surfaces and stronger text /
// boundary contrast make the selected day and dense lists readable.
const graphiteReadability = {
  light: { canvas: "#f3f5f6", floor: "#ffffff", surface: "#e9ecef", raised: "#dde1e5", highest: "#d3d9de", ink: "#151b20", muted: "#343e47", outline: "#59636b", line: "#a5adb4", primary: "#33414d", onPrimary: "#ffffff", bloom: "#d6dde2", onBloom: "#202b34", petal: "#d6dbdf", onPetal: "#222c34", accent: "#53616e", onAccent: "#ffffff" },
  dark: { canvas: "#171b1f", floor: "#101316", surface: "#21272c", raised: "#293137", highest: "#333c43", ink: "#f2f5f7", muted: "#cfd6db", outline: "#a9b5be", line: "#59646e", primary: "#dae2e8", onPrimary: "#202a32", bloom: "#343f48", onBloom: "#f4f7fa", petal: "#3a454e", onPetal: "#f0f4f6", accent: "#aab8c3", onAccent: "#202a32" },
};

export function backgroundTokens(value, darkMode = false) {
  const name = getBackgroundName(value);
  if (name === "classic") return {};
  const mode = darkMode ? "dark" : "light";
  const material = glass[name];
  const source = palettes[name] || (material && palettes[material.palette]) || paper[name];
  const amount = material ? (material.chroma ?? 0.38) : (paper[name] ? 0.72 : 0.55);
  const roles = source.retainAccent ? source[mode] : Object.fromEntries(
    Object.entries(source[mode]).map(([role, value]) => [role, mutedColor(value, amount)])
  );
  // Explicit surface tints are already restrained. Do not desaturate them
  // back into the same gray, which would erase the visible distinction.
  if (material?.tones) Object.assign(roles, material.tones[mode]);
  if (name === "graphite") Object.assign(roles, graphiteReadability[mode]);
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
    // Frosted rather than mirror-polished: keep rims visible without bright glare.
    const restrained = (value, factor) => Math.round(value * factor * 1000) / 1000;
    tokens["--glass-edge"] = rgba(material.edgeColor?.[index] ?? "#ffffff", restrained(material.edge[index], 0.52));
    tokens["--glass-reflection"] = rgba("#ffffff", restrained(material.gloss[index], 0.36));
    tokens["--glass-shadow"] = darkMode ? "rgba(0, 0, 0, 0.30)" : "rgba(34, 48, 76, 0.12)";
    tokens["--glass-filter"] = "blur(" + material.blur + "px) saturate(" + material.saturation + ")";
    // Fixed mobile surfaces are continuously recomposited during scroll.
    // Keep the material's saturation and proportional blur while reducing
    // the sampling radius. Desktop retains the original finish.
    tokens["--glass-mobile-filter"] = "blur(" + Math.round(material.blur * 0.45 * 100) / 100 + "px) saturate(" + material.saturation + ")";
    // Each additional finish has a distinct direction and material character.
    // Derive the wash from the accessible palette so both color modes stay coherent.
    const tint = (role, light, dark) => rgba(roles[role], restrained(darkMode ? dark : light, 0.64));
    const finishes = {
      silk: `linear-gradient(160deg, ${rgba("#ffffff", darkMode ? 0.025 : 0.12)}, transparent 50%, ${tint("floor", 0.22, 0.30)})`,
      prism: `linear-gradient(123deg, ${rgba("#9edce0", darkMode ? 0.13 : 0.20)}, transparent 34%, ${rgba("#c6b0ef", darkMode ? 0.14 : 0.20)} 68%, ${rgba("#f1b8c9", darkMode ? 0.075 : 0.12)})`,
      frost: `linear-gradient(155deg, ${rgba("#82baff", darkMode ? 0.15 : 0.16)}, transparent 58%, ${tint("bloom", 0.19, 0.16)})`,
      pearl: `linear-gradient(118deg, ${rgba("#ffffff", darkMode ? 0.045 : 0.13)}, transparent 26%, ${tint("bloom", 0.24, 0.20)} 56%, ${tint("accent", 0.20, 0.18)} 76%, transparent)`,
      jade: `linear-gradient(165deg, ${tint("bloom", 0.38, 0.32)}, transparent 58%, ${tint("primary", 0.12, 0.13)})`,
      amber: `radial-gradient(ellipse at 92% 8%, ${tint("primary", 0.19, 0.17)}, transparent 57%), linear-gradient(128deg, ${tint("bloom", 0.38, 0.33)}, transparent 58%, ${tint("accent", 0.18, 0.15)})`,
      smoke: `linear-gradient(160deg, ${tint("muted", 0.11, 0.07)}, transparent 42%, ${tint("floor", 0.28, 0.48)})`,
      rose: `radial-gradient(ellipse at 8% 0%, ${tint("bloom", 0.42, 0.30)}, transparent 64%), radial-gradient(ellipse at 100% 100%, ${tint("accent", 0.23, 0.18)}, transparent 70%)`,
    };
    if (material.coat) tokens["--glass-coat"] = finishes[material.coat];

  }
  return tokens;
}
