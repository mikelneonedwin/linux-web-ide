import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
	return (
		<input
			className={cn(
				"flex h-8 w-full rounded-md border border-white/10 bg-black/30 px-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400/60 aria-invalid:border-red-400/60",
				className,
			)}
			{...props}
		/>
	);
}
