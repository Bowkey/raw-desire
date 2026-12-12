"use client";

import { useState, type ReactNode } from "react";
import { AgeGateModal } from "./AgeGateModal";

export function AgeVerificationProvider({ children }: { children: ReactNode }) {
  const [verified, setVerified] = useState(false);

  return (
    <>
      {children}
      <AgeGateModal open={!verified} onConfirm={() => setVerified(true)} />
    </>
  );
}
