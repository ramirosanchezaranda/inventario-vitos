import * as React from "react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "ghost";
  size?: "sm" | "md";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "md", ...props }, ref) => {
    const base =
      "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors " +
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:pointer-events-none";

    const sizes = size === "sm" ? "h-9 px-3" : "h-10 px-4";
    const styles =
      variant === "default"
        ? "bg-foreground text-background hover:opacity-90"
        : variant === "secondary"
          ? "bg-muted text-foreground hover:bg-muted/80"
          : "hover:bg-accent";

    return <button ref={ref} className={cn(base, sizes, styles, className)} {...props} />;
  }
);
Button.displayName = "Button";
