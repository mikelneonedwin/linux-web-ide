"use client";

import dynamic from "next/dynamic";

const Ide = dynamic(() => import("@/components/ide/ide").then((mod) => mod.Ide), {
	ssr: false,
	loading: () => <IdeSkeleton />,
});

function IdeSkeleton() {
	return (
		<div className="flex h-dvh animate-pulse flex-col bg-ide-bg">
			<div className="h-11 shrink-0 border-b border-white/10" />
			<div className="flex min-h-0 flex-1">
				<div className="w-56 shrink-0 border-r border-white/10 p-3">
					<div className="h-3 w-20 rounded bg-white/10" />
					<div className="mt-6 space-y-3">
						<div className="h-2.5 w-28 rounded bg-white/5" />
						<div className="h-2.5 w-24 rounded bg-white/5" />
						<div className="h-2.5 w-32 rounded bg-white/5" />
					</div>
				</div>
				<div className="flex min-w-0 flex-1 flex-col">
					<div className="min-h-0 flex-1 p-6">
						<div className="h-2.5 w-2/3 rounded bg-white/5" />
						<div className="mt-3 h-2.5 w-1/2 rounded bg-white/5" />
						<div className="mt-3 h-2.5 w-3/5 rounded bg-white/5" />
					</div>
					<div className="h-[38%] min-h-36 shrink-0 border-t border-white/10 p-3">
						<div className="h-3 w-16 rounded bg-white/10" />
					</div>
				</div>
			</div>
		</div>
	);
}

export default function Home() {
	return <Ide />;
}
