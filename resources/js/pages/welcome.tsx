import { Head, Link } from '@inertiajs/react';
import { BrandMark } from '../components/brand-mark';

const capabilities = [
    {
        number: '01',
        title: 'Coordinate',
        description: 'Give Atlas a brief and shape the work together.',
    },
    {
        number: '02',
        title: 'Collaborate',
        description: 'Bring focused roles into one shared workspace.',
    },
    {
        number: '03',
        title: 'Review',
        description: 'Keep plans visible and decisions in your hands.',
    },
];

export default function Welcome() {
    return (
        <>
            <Head title="AI Virtual Company" />
            <main className="min-h-screen bg-[#f7f8f6] px-6 py-8 text-[#29322c] sm:px-10 lg:px-16">
                <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl flex-col">
                    <header className="flex items-center justify-between">
                        <Link
                            href="/w"
                            className="flex items-center gap-3"
                            aria-label="AI Virtual Company home"
                        >
                            <BrandMark className="h-10 w-10 text-[#5b7362]" />
                            <span>
                                <span className="block text-sm font-semibold tracking-tight">
                                    AI Virtual Company
                                </span>
                                <span className="mt-0.5 block text-xs text-[#737e76]">
                                    Director workspace
                                </span>
                            </span>
                        </Link>
                        <span className="hidden items-center gap-2 rounded-full border border-[#e1e5e1] bg-white px-3 py-1.5 text-xs text-[#737e76] sm:flex">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#6d8373]" />
                            Your workspace
                        </span>
                    </header>

                    <section className="grid flex-1 items-center gap-14 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20 lg:py-20">
                        <div className="max-w-2xl">
                            <p className="mb-5 text-xs font-semibold tracking-[0.14em] text-[#5b7362] uppercase">
                                A calmer way to build together
                            </p>
                            <h1 className="max-w-xl text-4xl leading-[1.1] font-semibold tracking-[-0.04em] text-[#29322c] sm:text-5xl lg:text-6xl">
                                Make room for your next big idea.
                            </h1>
                            <p className="mt-6 max-w-lg text-base leading-7 text-[#737e76] sm:text-lg">
                                Bring planning, focused AI roles, and your
                                virtual office into one clear place. You set the
                                direction; your team helps move it forward.
                            </p>

                            <div className="mt-9 flex flex-wrap items-center gap-3">
                                <Link
                                    href="/director"
                                    className="inline-flex items-center gap-3 rounded-lg bg-[#405748] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#34483b] hover:shadow-md"
                                >
                                    Open director workspace
                                    <span aria-hidden="true">→</span>
                                </Link>
                                <Link
                                    href="/office"
                                    className="rounded-lg border border-[#dce2dc] bg-white px-5 py-3 text-sm font-medium text-[#405748] transition hover:border-[#9eafa2] hover:bg-[#f1f3f0]"
                                >
                                    Explore the office
                                </Link>
                            </div>

                            <p className="mt-5 text-xs text-[#879189]">
                                Private local workspace · You stay in control
                            </p>
                        </div>

                        <div className="relative mx-auto w-full max-w-[460px]">
                            <div
                                aria-hidden="true"
                                className="absolute -inset-8 rounded-[2rem] bg-[#edf1ed]"
                            />
                            <div className="relative overflow-hidden rounded-2xl border border-[#e1e5e1] bg-white p-6 shadow-[0_24px_64px_rgba(41,50,44,0.08)] sm:p-8">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-medium text-[#879189]">
                                            YOUR VIRTUAL OFFICE
                                        </p>
                                        <h2 className="mt-2 text-lg font-semibold">
                                            A team in sync
                                        </h2>
                                    </div>
                                    <BrandMark className="h-9 w-9 text-[#5b7362]" />
                                </div>

                                <svg
                                    aria-label="Seven connected roles around a shared workspace"
                                    className="mt-6 h-auto w-full"
                                    viewBox="0 0 400 250"
                                    fill="none"
                                    role="img"
                                >
                                    <path
                                        d="M200 124 96 63M200 124 304 63M200 124 96 187M200 124 304 187M200 124 200 30M200 124 200 220M200 124 68 97"
                                        stroke="#dce5dc"
                                        strokeWidth="1.5"
                                        strokeDasharray="4 6"
                                    />
                                    <rect
                                        x="145"
                                        y="83"
                                        width="110"
                                        height="82"
                                        rx="14"
                                        fill="#f7f8f6"
                                        stroke="#dce5dc"
                                    />
                                    <rect
                                        x="168"
                                        y="104"
                                        width="64"
                                        height="40"
                                        rx="8"
                                        fill="#edf1ed"
                                    />
                                    <path
                                        d="m184 125 10 9 20-21"
                                        stroke="#5b7362"
                                        strokeWidth="3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                    <circle
                                        cx="96"
                                        cy="63"
                                        r="15"
                                        fill="#eef2ee"
                                    />
                                    <circle
                                        cx="96"
                                        cy="63"
                                        r="5"
                                        fill="#5b7362"
                                    />
                                    <circle
                                        cx="304"
                                        cy="63"
                                        r="15"
                                        fill="#eef2ee"
                                    />
                                    <circle
                                        cx="304"
                                        cy="63"
                                        r="5"
                                        fill="#849a8a"
                                    />
                                    <circle
                                        cx="96"
                                        cy="187"
                                        r="15"
                                        fill="#f4f0e8"
                                    />
                                    <circle
                                        cx="96"
                                        cy="187"
                                        r="5"
                                        fill="#aa8e63"
                                    />
                                    <circle
                                        cx="304"
                                        cy="187"
                                        r="15"
                                        fill="#eef2ee"
                                    />
                                    <circle
                                        cx="304"
                                        cy="187"
                                        r="5"
                                        fill="#6d8373"
                                    />
                                    <circle
                                        cx="200"
                                        cy="30"
                                        r="15"
                                        fill="#f4f0e8"
                                    />
                                    <circle
                                        cx="200"
                                        cy="30"
                                        r="5"
                                        fill="#aa8e63"
                                    />
                                    <circle
                                        cx="200"
                                        cy="220"
                                        r="15"
                                        fill="#f2ecec"
                                    />
                                    <circle
                                        cx="200"
                                        cy="220"
                                        r="5"
                                        fill="#b27067"
                                    />
                                    <circle
                                        cx="68"
                                        cy="97"
                                        r="15"
                                        fill="#eef2f8"
                                    />
                                    <circle
                                        cx="68"
                                        cy="97"
                                        r="5"
                                        fill="#647c9a"
                                    />
                                </svg>

                                <div className="mt-5 flex items-center justify-between border-t border-[#edf0ed] pt-4">
                                    <span className="text-sm font-medium">
                                        Shared workspace
                                    </span>
                                    <span className="text-xs text-[#879189]">
                                        7 roles · 1 direction
                                    </span>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section
                        className="grid gap-8 border-t border-[#e1e5e1] py-8 sm:grid-cols-3 sm:gap-10"
                        aria-label="Workspace capabilities"
                    >
                        {capabilities.map((capability) => (
                            <article
                                key={capability.number}
                                className="flex gap-4"
                            >
                                <span className="pt-0.5 font-mono text-xs text-[#879189]">
                                    {capability.number}
                                </span>
                                <div>
                                    <h2 className="text-sm font-semibold">
                                        {capability.title}
                                    </h2>
                                    <p className="mt-1 text-sm leading-6 text-[#737e76]">
                                        {capability.description}
                                    </p>
                                </div>
                            </article>
                        ))}
                    </section>
                </div>
            </main>
        </>
    );
}
