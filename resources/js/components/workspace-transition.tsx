import { router } from '@inertiajs/react';
import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
} from 'react';
import type {
    AnimationEvent,
    CSSProperties,
    MouseEvent,
    ReactNode,
} from 'react';
import { BrandMark } from './brand-mark';

const transitionDuration = 220;
const transitionCloseFallbackDuration = 260;
const closingAnimationName = 'workspace-transition-fade-out';

interface WorkspaceTransition {
    label: string;
    phase: 'opening' | 'covered' | 'closing';
    x: number;
    y: number;
}

type NavigateWithTransition = (
    href: string,
    label: string,
    event: MouseEvent,
) => void;

const WorkspaceTransitionContext = createContext<NavigateWithTransition | null>(
    null,
);

interface WorkspaceTransitionProviderProps {
    children: ReactNode;
}

export function WorkspaceTransitionProvider({
    children,
}: WorkspaceTransitionProviderProps) {
    const [transition, setTransition] = useState<WorkspaceTransition | null>(
        null,
    );
    const isTransitioning = useRef(false);
    const transitionTimer = useRef<number | null>(null);

    const navigate = useCallback<NavigateWithTransition>(
        (href, label, event) => {
            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
            ) {
                return;
            }

            event.preventDefault();

            if (isTransitioning.current) {
                return;
            }

            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                router.visit(href);

                return;
            }

            isTransitioning.current = true;

            const bounds = event.currentTarget.getBoundingClientRect();
            const x =
                event.detail === 0
                    ? bounds.left + bounds.width / 2
                    : event.clientX;
            const y =
                event.detail === 0
                    ? bounds.top + bounds.height / 2
                    : event.clientY;

            setTransition({
                label,
                phase: 'opening',
                x,
                y,
            });

            transitionTimer.current = window.setTimeout(() => {
                setTransition((current) =>
                    current ? { ...current, phase: 'covered' } : current,
                );

                router.visit(href, {
                    onFinish: () => {
                        setTransition((current) =>
                            current
                                ? { ...current, phase: 'closing' }
                                : current,
                        );
                        transitionTimer.current = window.setTimeout(() => {
                            isTransitioning.current = false;
                            setTransition(null);
                        }, transitionCloseFallbackDuration);
                    },
                });
            }, transitionDuration);
        },
        [],
    );

    const handleAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
        if (
            event.target !== event.currentTarget ||
            event.animationName !== closingAnimationName ||
            transition?.phase !== 'closing'
        ) {
            return;
        }

        if (transitionTimer.current !== null) {
            window.clearTimeout(transitionTimer.current);
        }

        isTransitioning.current = false;
        setTransition(null);
    };

    const transitionStyle: CSSProperties | undefined = transition
        ? ({
              '--workspace-transition-x': `${transition.x}px`,
              '--workspace-transition-y': `${transition.y}px`,
          } as CSSProperties)
        : undefined;

    return (
        <WorkspaceTransitionContext.Provider value={navigate}>
            {children}
            {transition && (
                <div
                    className={`workspace-transition is-${transition.phase}`}
                    style={transitionStyle}
                    role="status"
                    aria-live="polite"
                    onAnimationEnd={handleAnimationEnd}
                >
                    <div className="workspace-transition__content">
                        <BrandMark className="workspace-transition__mark mx-auto h-12 w-12 text-[#5b7362]" />
                        <p className="mt-5 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
                            AI Virtual Company
                        </p>
                        <p className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                            {transition.label}
                        </p>
                        <div
                            aria-hidden="true"
                            className="workspace-transition__rule"
                        />
                        <p className="mt-3 text-xs text-slate-400">
                            Membuka ruang kerja
                        </p>
                    </div>
                </div>
            )}
        </WorkspaceTransitionContext.Provider>
    );
}

export function useWorkspaceTransition(): NavigateWithTransition {
    const navigate = useContext(WorkspaceTransitionContext);

    if (!navigate) {
        throw new Error(
            'Workspace navigation must be used inside WorkspaceTransitionProvider.',
        );
    }

    return navigate;
}
