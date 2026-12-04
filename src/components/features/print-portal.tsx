"use client";

import {useEffect, type ReactNode} from "react";
import {createPortal} from "react-dom";

/**
 * Prints its children alone on the page. They sit directly under <body>, where
 * the print styles in globals.css hide everything else. The page title becomes
 * the suggested PDF file name. Unmount it in `onDone`.
 */
export function PrintPortal({title, onDone, children}: {title: string; onDone: () => void; children: ReactNode}) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    window.addEventListener("afterprint", onDone);
    const timer = setTimeout(() => window.print(), 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", onDone);
      document.title = previous;
    };
    // Runs once per mount: a re-render must not open the print window again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(<div className="invoice-print">{children}</div>, document.body);
}
