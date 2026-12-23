"use client";
import { CalendarDays, type LucideIcon } from "lucide-react";
import { type ButtonHTMLAttributes, type ReactNode } from "react";

export function Button({
  children,
  onClick,
  primary = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button className={`btn ${primary ? "primary" : ""} ${className}`} onClick={onClick} {...props}>
      {children}
    </button>
  );
}

export function Empty({
  icon: Icon = CalendarDays,
  title,
  text,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Icon size={30} strokeWidth={1.4} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={"badge " + tone}>{children}</span>;
}
