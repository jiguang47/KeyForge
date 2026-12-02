import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "utility" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "utility", size = "md", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#0075de] text-[#ffffff] hover:bg-[#0064bf] active:bg-[#005bab] active:scale-[0.98] rounded-full border border-transparent font-medium",
      secondary:
        "bg-[#ffffff] text-[#111110] hover:bg-[#f6f5f4] active:scale-[0.98] rounded-full border border-[#e6e6e6] font-medium",
      utility:
        "bg-[#ffffff] text-[#111110] hover:bg-[#f6f5f4] active:bg-[#f0efed] rounded-[8px] border border-[#e6e6e6] font-medium",
      ghost:
        "bg-transparent text-[#31302e] hover:bg-[#f0efed] rounded-[6px] border border-transparent font-medium",
      danger:
        "bg-[#ffffff] text-[#793400] hover:bg-[#fff6ef] rounded-[8px] border border-[#e6e6e6] font-medium",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "min-h-[34px] px-3 py-1 text-[13px]",
      md: "min-h-[38px] px-4 py-1.5 text-[14px]",
      lg: "min-h-[44px] px-5 py-2.5 text-[15px]",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0075de]/35",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "w-full min-h-[38px] bg-[#ffffff] text-[#111110] placeholder:text-[#615d59] text-[14px] rounded-[5px] border border-[#dddddd] px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:border-[#0075de] focus-visible:ring-2 focus-visible:ring-[#0075de]/20",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full bg-[#ffffff] text-[#111110] placeholder:text-[#615d59] text-[14px] rounded-[5px] border border-[#dddddd] px-3 py-2 transition-colors focus-visible:outline-none focus-visible:border-[#0075de] focus-visible:ring-2 focus-visible:ring-[#0075de]/20",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function SurfaceCard({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("bg-[#ffffff] border border-[#e6e6e6] rounded-[12px]", className)}
      {...props}
    >
      {children}
    </div>
  );
}

const DOT_COLORS: Record<string, string> = {
  green: "bg-[#1aae39]",
  blue: "bg-[#0075de]",
  sky: "bg-[#62aef0]",
  orange: "bg-[#dd5b00]",
  teal: "bg-[#2a9d99]",
  purple: "bg-[#391c57]",
  pink: "bg-[#ff64c8]",
  muted: "bg-[#615d59]",
};

export function StatusPill({
  tone = "muted",
  children,
  className,
}: {
  tone?: keyof typeof DOT_COLORS | string;
  children: React.ReactNode;
  className?: string;
}) {
  const dotClass = DOT_COLORS[tone] || DOT_COLORS.muted;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] border border-[#e6e6e6] px-2.5 py-0.5 text-[12px] font-medium text-[#31302e]",
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClass)} />
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[8px] bg-[#eae8e4]", className)} />;
}
