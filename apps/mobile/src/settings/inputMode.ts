export type InputMode = "pen" | "touch" | "both";

let currentMode: InputMode = "both";

export function getInputMode(): InputMode {
  return currentMode;
}

export function setInputMode(mode: InputMode) {
  currentMode = mode;
}
