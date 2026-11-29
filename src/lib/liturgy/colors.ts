export const LIT_COLORS: Record<string, { hex: string; name: string }> = {
  green: { hex: "#2E7D4F", name: "Green" }, violet: { hex: "#6B3FA0", name: "Violet" }, white: { hex: "#F7F3E3", name: "White" },
  red: { hex: "#B3261E", name: "Red" }, rose: { hex: "#E08DB0", name: "Rose" }, black: { hex: "#222222", name: "Black" }, gold: { hex: "#C9A227", name: "Gold" },
};
export const litColor = (c: string) => LIT_COLORS[c] ?? LIT_COLORS.white;
