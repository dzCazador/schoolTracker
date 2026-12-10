"use client";

import { useEffect } from "react";
import { API_URL } from "../services/api";

/**
 * Render's free web service sleeps after about 15 minutes without traffic.
 * While an app page stays open, this pings the public health endpoint every
 * 10 minutes so the instance stays warm. Background tabs are still pinged;
 * browsers throttle their timers, but the interval keeps firing.
 */
const KEEP_ALIVE_INTERVAL_MS = 10 * 60 * 1000;

export function KeepAlive() {
  useEffect(() => {
    const ping = () => {
      fetch(`${API_URL}/api/health`, { cache: "no-store" }).catch(() => undefined);
    };

    const id = window.setInterval(ping, KEEP_ALIVE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  return null;
}
