export type StudyMode = "notes" | "web" | "practice";

const PREFIX = "tidyai.studyMode.";
const MODES = new Set<StudyMode>(["notes", "web", "practice"]);

export function loadStudyMode(chatId: string): StudyMode {
  if (!chatId) return "web";
  try {
    const raw = localStorage.getItem(PREFIX + chatId) || "web";
    return MODES.has(raw as StudyMode) ? (raw as StudyMode) : "web";
  } catch {
    return "web";
  }
}

export function saveStudyMode(chatId: string, mode: StudyMode): void {
  if (!chatId) return;
  try {
    localStorage.setItem(PREFIX + chatId, mode);
  } catch {
    // Private mode can refuse writes.
  }
}
