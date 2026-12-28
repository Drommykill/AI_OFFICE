import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/config/office-config';
import type { AgentInspection } from '../game/config/office-config';
import { OfficeScene } from '../game/scenes/office-scene';

export type OfficeCanvasSelectedAgent = AgentInspection;

interface OfficeCanvasProps {
    onSelectedAgentChange?: (agent: OfficeCanvasSelectedAgent | null) => void;
    onInteractionFeedback?: (message: string) => void;
}

export function OfficeCanvas({
    onSelectedAgentChange,
    onInteractionFeedback,
}: OfficeCanvasProps = {}) {
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const container = containerRef.current;

        if (!container) {
            return;
        }

        const config: Phaser.Types.Core.GameConfig = {
            type: Phaser.AUTO,
            parent: container,
            width: Math.max(container.clientWidth, WORLD_WIDTH),
            height: Math.max(container.clientHeight, WORLD_HEIGHT),
            pixelArt: true,
            antialias: false,
            roundPixels: true,
            backgroundColor: '#2e3047',
            callbacks: {
                preBoot: (game) => {
                    game.registry.set(
                        'onOfficeAgentSelected',
                        onSelectedAgentChange,
                    );
                    game.registry.set(
                        'onOfficeInteractionFeedback',
                        onInteractionFeedback,
                    );
                },
            },
            scene: [OfficeScene],
            scale: {
                mode: Phaser.Scale.RESIZE,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
        };

        const game = new Phaser.Game(config);

        return () => {
            game.registry.remove('onOfficeAgentSelected');
            game.registry.remove('onOfficeInteractionFeedback');
            game.destroy(true);
        };
    }, [onInteractionFeedback, onSelectedAgentChange]);

    return (
        <div
            ref={containerRef}
            className="relative h-full min-h-[480px] w-full overflow-hidden rounded-xl border border-[#2e3047]/20 bg-[#2e3047]"
            aria-label="Kanvas kantor virtual 2D pixel art"
        />
    );
}
