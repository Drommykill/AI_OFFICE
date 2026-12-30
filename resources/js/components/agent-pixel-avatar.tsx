import type { AgentRole } from '../game/config/office-config';

interface AgentPixelAvatarProps {
    role: AgentRole;
    className?: string;
}

interface PixelAvatarPalette {
    hair: string;
    skin: string;
    shade: string;
    accent: string;
    glasses: boolean;
}

const avatarPalettes: Record<AgentRole, PixelAvatarPalette> = {
    manager: {
        hair: '#292b35',
        skin: '#d59a75',
        shade: '#b9785f',
        accent: '#f4c95d',
        glasses: false,
    },
    researcher: {
        hair: '#402e2c',
        skin: '#c98969',
        shade: '#a86d55',
        accent: '#5aa9e6',
        glasses: true,
    },
    developer: {
        hair: '#263b38',
        skin: '#d59a75',
        shade: '#b9785f',
        accent: '#4f8a5b',
        glasses: false,
    },
    designer: {
        hair: '#382638',
        skin: '#e5ad87',
        shade: '#c78368',
        accent: '#e07a5f',
        glasses: false,
    },
    analyst: {
        hair: '#292b35',
        skin: '#d59a75',
        shade: '#b9785f',
        accent: '#3d5a80',
        glasses: true,
    },
    qa_tester: {
        hair: '#292b35',
        skin: '#e5ad87',
        shade: '#c78368',
        accent: '#d1495b',
        glasses: true,
    },
    secretary: {
        hair: '#4b3028',
        skin: '#c98969',
        shade: '#a86d55',
        accent: '#9b5de5',
        glasses: false,
    },
};

export function AgentPixelAvatar({
    role,
    className,
}: AgentPixelAvatarProps) {
    const palette = avatarPalettes[role];

    return (
        <span
            className={`grid shrink-0 place-items-center overflow-hidden ${className ?? ''}`}
            aria-hidden="true"
        >
            <svg
                viewBox="0 0 32 32"
                className="h-full w-full"
                shapeRendering="crispEdges"
            >
                <rect x="7" y="7" width="18" height="19" fill={palette.hair} />
                <rect x="9" y="11" width="14" height="14" fill={palette.skin} />
                <rect x="9" y="19" width="2" height="4" fill={palette.shade} />
                <rect x="21" y="19" width="2" height="4" fill={palette.shade} />
                <rect x="6" y="14" width="3" height="6" fill={palette.skin} />
                <rect x="23" y="14" width="3" height="6" fill={palette.skin} />
                <path
                    d="M7 12V8h3V5h12v3h3v7h-3v-4h-3v2h-5v-2h-4v4H7z"
                    fill={palette.hair}
                />
                <rect x="12" y="16" width="2" height="2" fill="#26323a" />
                <rect x="19" y="16" width="2" height="2" fill="#26323a" />
                <rect x="15" y="21" width="3" height="1" fill="#754b46" />
                <rect x="12" y="23" width="8" height="2" fill={palette.shade} />
                {palette.glasses && (
                    <>
                        <path
                            d="M10 15h5v5h-5zM18 15h5v5h-5zM15 17h3"
                            fill="none"
                            stroke="#354552"
                            strokeWidth="1.5"
                        />
                    </>
                )}
                {role === 'developer' && (
                    <>
                        <rect x="7" y="6" width="18" height="3" fill="#3e5e56" />
                        <rect x="6" y="8" width="3" height="4" fill="#3e5e56" />
                        <rect x="23" y="8" width="3" height="4" fill="#3e5e56" />
                    </>
                )}
                {role === 'designer' && (
                    <>
                        <rect x="20" y="5" width="5" height="5" fill={palette.hair} />
                        <rect x="25" y="12" width="2" height="2" fill="#e9c66c" />
                    </>
                )}
                {role === 'secretary' && (
                    <>
                        <rect x="12" y="3" width="9" height="3" fill={palette.hair} />
                        <rect x="20" y="4" width="3" height="3" fill={palette.accent} />
                    </>
                )}
                {role === 'manager' && (
                    <rect x="15" y="25" width="3" height="3" fill={palette.accent} />
                )}
                <rect x="10" y="12" width="2" height="1" fill="#f3c4a4" />
            </svg>
        </span>
    );
}
