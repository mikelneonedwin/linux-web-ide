import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
	default: "bg-emerald-500/90 text-emerald-950 hover:bg-emerald-400",
	destructive: "bg-red-500/90 text-red-950 hover:bg-red-400",
	outline: "border border-white/10 text-zinc-300 hover:bg-white/10",
};

export function Button({
	variant = "default",
	className,
	type = "button",
	...props
}: ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
	return (
		<button
			type={type}
			className={cn(
				"inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-40",
				VARIANTS[variant],
				className,
			)}
			{...props}
		/>
	);
}
