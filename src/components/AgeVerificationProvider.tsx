"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { AgeGateModal } from "./AgeGateModal";

const AgeVerificationContext = createContext<(() => void) | null>(null);

export function useAgeVerification() {
  const requestVerification = useContext(AgeVerificationContext);
  if (!requestVerification) {
    throw new Error("useAgeVerification must be used within AgeVerificationProvider.");
  }
  return requestVerification;
}

export function AgeVerificationProvider({ children }: { children: ReactNode }) {
  const [verified, setVerified] = useState(false);

  return (
    <AgeVerificationContext.Provider value={() => setVerified(false)}>
      {children}
      <AgeGateModal open={!verified} onConfirm={() => setVerified(true)} />
    </AgeVerificationContext.Provider>
  );
}
