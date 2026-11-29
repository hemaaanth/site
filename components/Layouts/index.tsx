import type { ReactNode } from "react";

import Footer from "../Footer";

export function Main({ children, photoLocation }: { children: ReactNode; photoLocation?: "page" | "location" }) {
  return (
    <>
      <main className="m:px-0 flex justify-center px-6 pt-8 sm:pt-32">
        <article className="w-full max-w-main grow">
          {children}
          <Footer photoLocation={photoLocation} />
        </article>
      </main>
    </>
  );
}
