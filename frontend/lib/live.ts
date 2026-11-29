"use client";

import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";

export type LiveEvent = { type: string; [k: string]: unknown };

/** Subscribes to the server-sent event stream and revalidates affected data. */
export function useLiveEvents(onEvent?: (e: LiveEvent) => void) {
  const { mutate } = useSWRConfig();
  const [connected, setConnected] = useState(false);
  const cb = useRef(onEvent);
  cb.current = onEvent;

  useEffect(() => {
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending = false;
    const flush = () => {
      pending = false;
      mutate((key) => typeof key === "string" && /^\/api\/(overview|tasks|activity|agents|budget|approvals|readiness|roblox|references)/.test(key));
    };
    const connect = () => {
      es = new EventSource("/api/events/stream");
      es.onopen = () => setConnected(true);
      es.onerror = () => {
        setConnected(false);
        es?.close();
        timer = setTimeout(connect, 4000);
      };
      es.onmessage = (m) => {
        try {
          const ev = JSON.parse(m.data) as LiveEvent;
          cb.current?.(ev);
        } catch {
          return;
        }
        if (!pending) {
          pending = true;
          setTimeout(flush, 400); // coalesce bursts
        }
      };
    };
    connect();
    return () => {
      es?.close();
      if (timer) clearTimeout(timer);
    };
  }, [mutate]);

  return connected;
}
