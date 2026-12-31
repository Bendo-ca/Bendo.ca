"use client";
import { signOut } from "@/lib/auth-client";
export function ExitSession({ label }: { label: string }) {
  return (
    <button
      className="text-sm text-blue-700 underline"
      onClick={() => void signOut()}
    >
      {label}
    </button>
  );
}
