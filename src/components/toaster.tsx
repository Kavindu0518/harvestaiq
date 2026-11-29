"use client";

import type { ComponentProps } from "react";
import { useTheme } from "next-themes";
import { Toaster as SonnerToaster } from "sonner";

type ToasterProps = ComponentProps<typeof SonnerToaster>;

export function Toaster(props: ToasterProps) {
  const { theme } = useTheme();
  const resolved =
    theme === "light" || theme === "dark" || theme === "system"
      ? theme
      : "system";

  return (
    <SonnerToaster
      theme={resolved}
      position="top-right"
      richColors
      closeButton
      expand={false}
      duration={4000}
      {...props}
    />
  );
}
