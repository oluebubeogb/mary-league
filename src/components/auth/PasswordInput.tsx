"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Password box with a show/hide eye. */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={`input pr-11 ${props.className ?? ""}`} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
        className="absolute inset-y-0 right-1 my-auto grid h-9 w-9 place-items-center rounded-full text-navy/50 transition hover:bg-mist hover:text-marian">
        {show ? <EyeOff className="h-4.5 w-4.5" aria-hidden="true" /> : <Eye className="h-4.5 w-4.5" aria-hidden="true" />}
      </button>
    </div>
  );
}
