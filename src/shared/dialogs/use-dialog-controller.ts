"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client.ts";
import type { DialogProps } from "./types";
export function useDialogController(props: DialogProps) {
  const {
    modal: m,
    close,
    data: d,
    isAdmin,
    busy,
    setModal,
    edit,
    remove,
    change,
    run,
    tasks,
    taskStatus,
    date,
    active,
    journal,
    payload,
  } = props;
  const [localError, setLocalError] = useState("");
  useEffect(() => {
    setLocalError("");
    const previous = document.activeElement as HTMLElement;
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const focus = () => {
      if (!dialog?.contains(document.activeElement)) {
        dialog?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
      }
    };
    const t = setTimeout(focus, 30);
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex="0"]',
        ),
      ).filter((e) => e.offsetParent !== null);
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    dialog?.addEventListener("keydown", trap);
    return () => {
      clearTimeout(t);
      dialog?.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [m]);
  const auth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.currentTarget));
    setLocalError("");
    if (
      await run(async () => {
        try {
          await api(m.type, {
            ...b,
            ...(m.type === "owner-setup" ? { invite: m.value?.invite } : {}),
          });
        } catch (e) {
          setLocalError((e as Error).message);
          throw e;
        }
      }, "Ви увійшли до облікового запису")
    )
      close();
  };
  return {
    active,
    auth,
    busy,
    change,
    close,
    d,
    date,
    edit,
    isAdmin,
    journal,
    localError,
    m,
    payload,
    remove,
    run,
    setModal,
    taskStatus,
    tasks,
  };
}
