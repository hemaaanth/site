import type { ReactNode } from "react";

import Footer from "../Footer";
import type { LockState } from "../LockIndicator";

export function Main({
  children,
  photoLocation,
  photoLock,
  footerRule = true,
  footerSpacing = "default",
}: {
  children: ReactNode;
  photoLocation?: "page" | "location";
  photoLock?: LockState;
  footerRule?: boolean;
  footerSpacing?: "default" | "flush";
}) {
  return (
    <>
      <main className="m:px-0 flex justify-center px-6 pt-8 sm:pt-32">
        <article className="w-full max-w-main grow">
          {children}
          <Footer photoLocation={photoLocation} photoLock={photoLock} rule={footerRule} spacing={footerSpacing} />
        </article>
      </main>
    </>
  );
}

export function ContentSection({
  children,
  className = "",
  width = "main",
  rule = true,
  spacing = "default",
}: {
  children: ReactNode;
  className?: string;
  width?: "main" | "wide";
  rule?: boolean;
  spacing?: "default" | "flush";
}) {
  return (
    <section
      className={["list-container", className, width === "wide" && "content-wide"].filter(Boolean).join(" ")}
      data-layout-rule={rule ? undefined : "hidden"}
      data-layout-spacing={spacing === "flush" ? "flush" : undefined}
    >
      {children}
    </section>
  );
}
