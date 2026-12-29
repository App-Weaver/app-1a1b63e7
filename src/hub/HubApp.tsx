"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KitchenGame } from "@/components/game/kitchen-game";
import {
  createHubBridge,
  isEmbeddedInHub,
  setHubAuthToken,
  type HubAuthSession,
} from "@/lib/hub-bridge";
import { HubNavigationProvider } from "./navigation";

export function HubApp() {
  const [pathname, setPathname] = useState("/");
  const [hubSession, setHubSession] = useState<HubAuthSession | null>(null);
  const embedded = useMemo(() => isEmbeddedInHub(), []);
  const bridgeRef = useRef<ReturnType<typeof createHubBridge> | null>(null);

  useEffect(() => {
    let active = true;
    const bridge = createHubBridge({
      onAuthChange(session) {
        if (!active) return;
        setHubAuthToken(session?.accessToken ?? null);
        setHubSession(session);
      },
    });
    bridgeRef.current = bridge;

    void bridge.getAuthSession().then((session) => {
      if (!active) return;
      setHubAuthToken(session?.accessToken ?? null);
      setHubSession(session);
    });

    return () => {
      active = false;
      bridge.destroy();
      bridgeRef.current = null;
    };
  }, []);

  const navigate = useCallback((href: string) => {
    const [rawPath = "/"] = href.split("?");
    setPathname(rawPath || "/");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }, []);

  return (
    <HubNavigationProvider value={navigate}>
      {pathname === "/auth" ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-[#120E0C] p-8 text-center text-[#FAF5EE]">
          <p className="text-3xl" aria-hidden="true">
            🏮
          </p>
          <p className="max-w-sm text-sm text-[#D6C3B0]">
            {hubSession
              ? `Signed in via Game Hub as ${hubSession.user.name || hubSession.user.email}. Manage your account from the Game Hub lobby.`
              : "Sign in from the Game Hub lobby to sync your progress across devices."}
          </p>
          <div className="flex items-center gap-2">
            {embedded && (
              <button
                type="button"
                onClick={() => bridgeRef.current?.exitToHub()}
                className="min-h-[44px] rounded-xl bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white"
              >
                Open Game Hub Lobby
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/")}
              className="min-h-[44px] rounded-xl border border-[#4A362A] bg-[#261C16] px-4 py-2 text-sm font-medium text-amber-100"
            >
              Back to Kitchen
            </button>
          </div>
        </main>
      ) : (
        <KitchenGame />
      )}
    </HubNavigationProvider>
  );
}
