"use client";
import type { ReactNode } from "react";
import { Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildAuthentication(
  context: Pick<DialogContext, "auth" | "busy" | "localError" | "m">,
): DialogDescriptor {
  const { auth, busy, localError, m } = context;
  let title = "";
  let content: ReactNode = null;

  title =
    m.type === "owner-setup"
      ? "Профіль власника"
      : m.type === "setup"
        ? "Налаштування профілю"
        : "Вхід";
  content = (
    <>
      {m.type === "owner-setup" && (
        <p className="modal-intro">
          Створіть окремий логін і пароль для керування групою та перегляду аналітики.
        </p>
      )}
      {m.type === "setup" && (
        <p className="modal-intro">
          Візьміть значення <code>INITIAL_SETUP_KEY</code> з локального файлу <code>.dev.vars</code>{" "}
          і створіть власний пароль.
        </p>
      )}
      <form className="auth-form" onSubmit={auth}>
        {m.type === "setup" && (
          <label>
            Код початкового налаштування
            <input name="setupKey" required autoComplete="off" />
          </label>
        )}
        <label>
          Логін
          <input
            name="login"
            required
            minLength={3}
            maxLength={40}
            pattern="[a-zA-Z0-9_.\-]+"
            autoComplete="username"
          />
        </label>
        <label>
          {m.type !== "login" ? "Створіть пароль" : "Пароль"}
          <input
            name="password"
            type="password"
            required
            minLength={m.type !== "login" ? 12 : 1}
            maxLength={256}
            autoComplete={m.type !== "login" ? "new-password" : "current-password"}
          />
          {m.type !== "login" && <small>Щонайменше 12 символів.</small>}
        </label>
        {localError && (
          <div className="form-error" role="alert">
            {localError}
          </div>
        )}
        <Button primary type="submit" disabled={busy}>
          {busy ? "Зачекайте…" : m.type !== "login" ? "Створити обліковий запис" : "Увійти"}
        </Button>
      </form>
    </>
  );

  return { title, content };
}
