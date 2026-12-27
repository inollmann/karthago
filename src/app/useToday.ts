import { useEffect, useState } from "react";
import { todayKey } from "@/mood/model";

/** The current day (YYYY-MM-DD); changes at midnight while the app stays open. */
export function useToday() {
  const [today, setToday] = useState(() => todayKey());
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
