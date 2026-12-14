"use client";

import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AgeGateModal } from "./AgeGateModal";

const AgeVerificationContext = createContext<(() => void) | null>(null);
const AGE_VERIFIED_KEY = "raw-desire-age-verified";

function subscribeToAgeVerification(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getStoredAgeVerification() {
  try {
    return window.localStorage.getItem(AGE_VERIFIED_KEY) === "true";
  } catch (error) {
    console.error("Unable to read saved age verification.", error);
    return false;
  }
}

function getServerAgeVerification() {
  return false;
}

export function useAgeVerification() {
  const requestVerification = useContext(AgeVerificationContext);
  if (!requestVerification) {
    throw new Error("useAgeVerification must be used within AgeVerificationProvider.");
  }
  return requestVerification;
}

export function AgeVerificationProvider({ children }: { children: ReactNode }) {
  const storedVerification = useSyncExternalStore(
    subscribeToAgeVerification,
    getStoredAgeVerification,
    getServerAgeVerification,
  );
  const [confirmedThisSession, setConfirmedThisSession] = useState(false);
  const [complianceNoticeRequested, setComplianceNoticeRequested] = useState(false);

  function confirmAge() {
    try {
      window.localStorage.setItem(AGE_VERIFIED_KEY, "true");
    } catch (error) {
      console.error("Unable to save age verification.", error);
    }
    setConfirmedThisSession(true);
    setComplianceNoticeRequested(false);
  }

  return (
    <AgeVerificationContext.Provider value={() => setComplianceNoticeRequested(true)}>
      {children}
      <AgeGateModal
        open={(!storedVerification && !confirmedThisSession) || complianceNoticeRequested}
        onConfirm={confirmAge}
      />
    </AgeVerificationContext.Provider>
  );
}
