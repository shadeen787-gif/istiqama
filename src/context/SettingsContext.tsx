import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Sensitivity = "light" | "medium" | "high";

interface SettingsValue {
  sound: boolean;
  setSound: (v: boolean) => void;
  sensitivity: Sensitivity;
  setSensitivity: (v: Sensitivity) => void;
}

const STORAGE_KEY = "istiqamah-settings";
const SettingsContext = createContext<SettingsValue | null>(null);

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as { sound: boolean; sensitivity: Sensitivity };
  } catch {
    /* ignore malformed storage */
  }
  return { sound: true, sensitivity: "medium" as Sensitivity };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const initial = load();
  const [sound, setSound] = useState(initial.sound);
  const [sensitivity, setSensitivity] = useState<Sensitivity>(initial.sensitivity);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sound, sensitivity }));
    } catch {
      /* prototype only — ignore storage errors */
    }
  }, [sound, sensitivity]);

  return (
    <SettingsContext.Provider value={{ sound, setSound, sensitivity, setSensitivity }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
