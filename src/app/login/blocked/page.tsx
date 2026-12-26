import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: "Login blocked | Aarti Collection",
  robots: { index: false },
};

// Only a message. The block itself is on the server, so leaving this page does not lift it.
export default function LoginBlockedPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-stone-200 p-8 sm:p-10 text-center">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
          You can&apos;t try again right now
        </h1>
        <p className="text-sm text-stone-600 mt-3 leading-relaxed">
          There were too many wrong passwords, so we have blocked this login for
          a while to keep the account safe. Please try again later.
        </p>
        <p className="text-sm text-stone-600 mt-3 leading-relaxed">
          Until then, even the correct password will not work.
        </p>
        <Link
          href="/"
          className="mt-8 w-full py-3.5 px-4 bg-[#287e6d] hover:bg-[#1e6255] text-white rounded-xl font-medium text-sm shadow-sm transition-all duration-200 flex items-center justify-center"
        >
          Back to store
        </Link>
        <Link
          href="/login"
          className="mt-4 inline-block text-sm font-medium text-stone-700 hover:text-stone-900 hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
