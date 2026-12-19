import { useState } from "react";
import { loadStudySession, storeStudySession, type StudySession } from "@/lib/study-session";

export function useStudySession(owner: string) {
  const [session, setSession] = useState(() => loadStudySession(owner));
  const [storageError, setStorageError] = useState(false);

  function save(next: StudySession | null) {
    setSession(next);
    setStorageError(!storeStudySession(owner, next));
  }

  return { session, save, storageError };
}
