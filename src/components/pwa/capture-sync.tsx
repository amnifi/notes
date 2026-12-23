"use client";

import { useEffect } from "react";
import { captureNote } from "@/app/app/notes/actions";
import { toast } from "@/components/ui/toast";
import {
  flushCaptures,
  setCaptureOwner,
  useQueuedCaptures,
} from "@/lib/capture-queue";
import { queueCaptureDraft } from "@/lib/device-data";

/** While notes wait, try again this often (a brief drop fires no `online`). */
const RETRY_MS = 30_000;

async function sendQueued() {
  const sent = await flushCaptures(async (item) => {
    const data = new FormData();
    data.set("id", item.id);
    data.set("text", item.text);
    data.set("kind", "note");
    await captureNote(data);
  });
  if (sent > 0) {
    toast.success(
      sent === 1 ? "Offline note synced" : `${sent} offline notes synced`,
    );
  }
}

/**
 * Sends the signed-in account's notes written offline once the app loads or
 * the connection returns, plus a Quick note draft left from before. Notes another account left here wait for them.
 */
export function CaptureSync({ userId }: { userId: string }) {
  const waiting = useQueuedCaptures().length > 0;

  useEffect(() => {
    setCaptureOwner(userId);
    queueCaptureDraft();
    void sendQueued();
  }, [userId]);

  useEffect(() => {
    const onOnline = () => void sendQueued();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void sendQueued(), RETRY_MS);
    return () => window.clearInterval(timer);
  }, [waiting]);

  return null;
}
