"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";

interface PrivacyContextValue {
  privacyMode: boolean;
  togglePrivacy: () => void;
  setPrivacyMode: (val: boolean) => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);
const PRIVACY_KEY = "finboomer_privacy_mode";

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [privacyMode, setPrivacyModeState] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PRIVACY_KEY);
      if (saved === "true") setPrivacyModeState(true);
    } catch {
      // ignore
    }
  }, []);

  const setPrivacyMode = useCallback((val: boolean) => {
    setPrivacyModeState(val);
    try {
      window.localStorage.setItem(PRIVACY_KEY, String(val));
    } catch {
      // ignore
    }
  }, []);

  const togglePrivacy = useCallback(() => {
    setPrivacyMode(!privacyMode);
  }, [privacyMode, setPrivacyMode]);

  return (
    <PrivacyContext.Provider value={{ privacyMode, togglePrivacy, setPrivacyMode }}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error("usePrivacy must be used within PrivacyProvider");
  return ctx;
}
