"use client";

import { usePathname, useRouter } from "next/navigation";
import { getDictionary, getLocaleFromPathname } from "@/lib/i18n";

export function SiteFooter(): React.JSX.Element {
  const router = useRouter();
  const locale = getLocaleFromPathname(usePathname());
  const dict = getDictionary(locale);

  // Ctrl+Shift+Click on the copyright line is the Section 11 hidden admin
  // entry point — discovery-only obscurity, not real security; /admin itself
  // still enforces full login regardless of how it's reached. Admin stays
  // unprefixed/English-only in both locales — internal tool, not duplicated.
  const handleClick = (e: React.MouseEvent<HTMLSpanElement>): void => {
    if (e.ctrlKey && e.shiftKey) {
      router.push("/admin/");
    }
  };

  return (
    <footer lang={locale === "bn" ? "bn" : undefined} className="border-t border-clay-line bg-clay-line/5">
      <div className="mx-auto max-w-6xl px-6 py-10 font-meta text-xs text-ink/50">
        <span onClick={handleClick}>{dict.footer.copyright(new Date().getFullYear())}</span>
        <style>{`.sa-credit{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;box-sizing:border-box;width:100%;margin:12px 0 0;padding:14px 16px;border-top:1px solid rgba(127,127,127,.25);font-size:13px;line-height:1.5}.sa-credit a{color:inherit;font-weight:700;text-decoration:none;border-bottom:2px solid #ffb000}.sa-pill{border:1px solid rgba(127,127,127,.35);border-radius:999px;padding:3px 12px}.sa-center{justify-content:center;text-align:center}@media(max-width:520px){.sa-credit{justify-content:center;text-align:center} }`}</style><div lang="en"><div className="sa-credit"><span>Designed &amp; developed by <a href="https://github.com/samiulAsumel" target="_blank" rel="noopener noreferrer">samiulAsumel</a></span><span className="sa-pill">Built with Claude Code</span></div></div>
      </div>
    </footer>
  );
}
