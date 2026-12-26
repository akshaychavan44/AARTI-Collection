import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: "Admin login blocked | Aarti Collection",
  robots: { index: false },
};

// Only a message. The block itself is on the server, so leaving this page does not lift it.
export default function AdminLoginBlockedPage() {
  return (
    <div className="min-h-screen bg-[#0b0f19] flex items-center justify-center p-4 text-slate-100 font-sans">
      <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800/90 rounded-3xl p-7 sm:p-8 shadow-2xl shadow-black/80 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 mb-5">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-white">
          You can&apos;t try again right now
        </h1>
        <p className="text-sm text-slate-300 mt-3 leading-relaxed">
          There were too many wrong passwords, so this login is blocked for a
          while. Please try again later.
        </p>
        <p className="text-sm text-slate-400 mt-3 leading-relaxed">
          Until then, even the correct password will not work.
        </p>
        <Link
          href="/"
          className="mt-7 w-full py-2.5 px-4 bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-bold rounded-xl text-sm transition-all flex items-center justify-center"
        >
          Back to store
        </Link>
        <Link
          href="/admin/login"
          className="mt-4 inline-block text-xs text-slate-400 hover:text-white transition-colors"
        >
          Back to admin sign in
        </Link>
      </div>
    </div>
  );
}
