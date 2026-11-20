"use client";

import { useState } from "react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Label text for the field. If omitted the input is unlabeled. */
  label?: string;
  /** Right-aligned content next to the label (e.g. "Forgot password?" link). */
  labelRight?: React.ReactNode;
};

/**
 * Password input with a show/hide eye toggle. Keeps the same visual
 * dimensions as a normal text input — the toggle sits inside the field
 * on the right so the width matches the email/name inputs above it.
 *
 * The toggle only affects what the user sees locally; the value is
 * still submitted as-typed, and `type` is swapped between "password"
 * and "text" so autofill / password managers still recognize the field.
 */
export default function PasswordInput({
  label,
  labelRight,
  id,
  className,
  ...inputProps
}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      {(label || labelRight) && (
        <div className="flex items-center justify-between">
          {label && (
            <label htmlFor={id} className="block text-sm font-medium">
              {label}
            </label>
          )}
          {labelRight}
        </div>
      )}
      <div className="relative mt-1">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={
            className ??
            "block w-full rounded-md border border-border bg-white px-3 py-2 pr-10 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          }
          {...inputProps}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted transition-colors hover:text-foreground"
          tabIndex={-1}
        >
          {visible ? (
            // Eye-off
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
              />
            </svg>
          ) : (
            // Eye
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
              />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
