import Link from "next/link";

import LockIndicator, { type LockState } from "../LockIndicator";

export default function Footer({
  photoLocation,
  photoLock,
  rule = true,
  spacing = "default",
}: {
  photoLocation?: "page" | "location";
  photoLock?: LockState;
  rule?: boolean;
  spacing?: "default" | "flush";
}) {
  return (
    <footer data-layout-spacing={spacing === "flush" ? "flush" : undefined} className="m:px-0 flex w-full justify-center pt-10 sm:pt-20">
      <div className="max-w-main flex-1">
        <div data-layout-rule={rule ? undefined : "hidden"} className="site-footer-rule flex h-full w-full items-end justify-between border-t border-solid border-neutral-500/10 pt-8 dark:border-neutral-900">
          <div className="flex-1">
            <ul className="flex flex-wrap gap-4 pb-6">
            <li>
              <Link href="/" className="link-fade">
                Home
              </Link>
              </li>
              <li>
              <Link href="/about" className="link-fade">
                About
              </Link>
              </li>
              <li>
              <Link href="/posts" className="link-fade">
                Posts
              </Link>
              </li>
              {photoLocation && (
                <li>
                  <Link href="/photos" className="link-fade inline-flex items-center gap-1 font-medium underline decoration-neutral-400/60 underline-offset-4" aria-current={photoLocation}>
                    Photos
                    {photoLock && <>
                      <LockIndicator state={photoLock} size={12} />
                      <span className="sr-only"> · Gallery {photoLock}</span>
                    </>}
                  </Link>
                </li>
              )}
              <li>
              <Link href="/studio" className="link-fade">
                Studio
              </Link>
              </li>
              <li>
              <Link href="/places" className="link-fade">
                Places
              </Link>
              </li>
              <li>
              <Link href="/colophon" className="link-fade">
                Colophon
              </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
