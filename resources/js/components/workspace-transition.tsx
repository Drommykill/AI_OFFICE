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

const transitionDuration = 180;
const transitionCloseFallbackDuration = 240;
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
                        <p className="text-[9px] font-semibold tracking-[0.3em] text-[#d6ac5f] uppercase">
                            AI Virtual Office{' '}
                            <span className="text-white/35">/</span> Workspace
                        </p>
                        <p className="mt-4 font-serif text-4xl text-white sm:text-6xl">
                            {transition.label}
                        </p>
                        <div
                            aria-hidden="true"
                            className="workspace-transition__rule"
                        />
                        <p className="mt-3 text-[9px] font-medium tracking-[0.2em] text-slate-400 uppercase">
                            Entering workspace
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
