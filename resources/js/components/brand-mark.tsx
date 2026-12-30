interface BrandMarkProps {
    className?: string;
}

export function BrandMark({ className = '' }: BrandMarkProps) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            viewBox="0 0 40 40"
            fill="none"
        >
            <rect
                x="1"
                y="1"
                width="38"
                height="38"
                rx="12"
                fill="currentColor"
                fillOpacity="0.1"
            />
            <path
                d="M12 13.5 20 9l8 4.5v9L20 27l-8-4.5v-9Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
            <path
                d="m12.5 14 7.5 4.5 7.5-4.5M20 18.5V27"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
            <circle cx="20" cy="18.5" r="2.2" fill="currentColor" />
            <circle cx="12" cy="13.5" r="1.6" fill="currentColor" />
            <circle cx="28" cy="13.5" r="1.6" fill="currentColor" />
        </svg>
    );
}
