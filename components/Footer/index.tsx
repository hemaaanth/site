import Link from "next/link";
import { useRouter } from "next/router";

const sections = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Posts", href: "/posts" },
  { label: "Photos", href: "/photos" },
  { label: "Studio", href: "/studio" },
  { label: "Places", href: "/places" },
  { label: "Colophon", href: "/colophon" },
];

export default function Footer({
  rule = true,
  spacing = "default",
}: {
  rule?: boolean;
  spacing?: "default" | "flush";
}) {
  const { pathname } = useRouter();

  return (
    <footer data-layout-spacing={spacing === "flush" ? "flush" : undefined} className="m:px-0 flex w-full justify-center pt-10 sm:pt-20">
      <div className="max-w-main flex-1">
        <div data-layout-rule={rule ? undefined : "hidden"} className="site-footer-rule flex h-full w-full items-end justify-between border-t border-solid border-neutral-500/10 pt-8 dark:border-neutral-900">
          <div className="flex-1">
            <ul className="flex flex-wrap gap-4 pb-6">
              {sections.map(({ label, href }) => {
                const current = pathname === href ? "page" : pathname.startsWith(href + "/") ? "location" : undefined;
                if (href === "/photos" && !current) return null;
                return (
                  <li key={href}>
                    <Link href={href} aria-current={current}
                      className={current ? "link-fade underline decoration-neutral-400/60 underline-offset-4" : "link-fade"}>
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
