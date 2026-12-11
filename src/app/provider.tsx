import { ThemeProvider } from "next-themes";
import React from "react";
import { TRPCReactProvider } from "~/trpc/react";

export default function Provider({ children }: { children: any }) {
  return (
    <TRPCReactProvider>
      {/* `data-theme` is the selector globals.css switches tokens on. */}
      <ThemeProvider
        attribute="data-theme"
        defaultTheme="dark"
        enableSystem
      >
        {children}
      </ThemeProvider>
    </TRPCReactProvider>
  );
}
