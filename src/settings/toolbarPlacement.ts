export type ToolbarPlacement = "top" | "bottom" | "left" | "right" | "float";

export const TOOLBAR_PLACEMENTS: Array<{ id: ToolbarPlacement; label: string }> = [
  { id: "top", label: "Cima" },
  { id: "bottom", label: "Baixo" },
  { id: "left", label: "Esq" },
  { id: "right", label: "Dir" },
  { id: "float", label: "Flutuar" },
];

let currentPlacement: ToolbarPlacement = "top";
let currentFloat = { x: 16, y: 48 };

export function getToolbarPlacement(): ToolbarPlacement {
  return currentPlacement;
}

export function setToolbarPlacement(placement: ToolbarPlacement) {
  currentPlacement = placement;
}

export function getToolbarFloat(): { x: number; y: number } {
  return currentFloat;
}

export function setToolbarFloat(position: { x: number; y: number }) {
  currentFloat = position;
}
