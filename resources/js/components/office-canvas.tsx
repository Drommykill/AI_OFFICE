import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/config/office-config';
import type { AgentInspection } from '../game/config/office-config';
import { OfficeScene } from '../game/scenes/office-scene';
import type { OfficeActivitySnapshot } from '../lib/office-activity';

export type OfficeCanvasSelectedAgent = AgentInspection;

interface OfficeCanvasProps {
    activity?: OfficeActivitySnapshot | null;
    onSelectedAgentChange?: (agent: OfficeCanvasSelectedAgent | null) => void;
    onInteractionFeedback?: (message: string) => void;
}

export function OfficeCanvas({
    activity,
    onSelectedAgentChange,
    onInteractionFeedback,
}: OfficeCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);

    useEffect(() => {
        const container = containerRef.current;

        if (!container) {
            return;
        }

        const config: Phaser.Types.Core.GameConfig = {
            type: Phaser.AUTO,
            parent: container,
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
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
                    game.registry.set('officeWorkPlanActivity', null);
                },
            },
            scene: [OfficeScene],
            scale: {
                mode: Phaser.Scale.FIT,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
        };

        const game = new Phaser.Game(config);
        gameRef.current = game;

        return () => {
            game.registry.remove('onOfficeAgentSelected');
            game.registry.remove('onOfficeInteractionFeedback');
            game.destroy(true);
            gameRef.current = null;
        };
    }, [onInteractionFeedback, onSelectedAgentChange]);

    useEffect(() => {
        gameRef.current?.registry.set(
            'officeWorkPlanActivity',
            activity ?? null,
        );
    }, [activity]);

    return (
        <div
            ref={containerRef}
            className="relative h-full min-h-0 w-full min-w-0 overflow-hidden rounded-3xl border border-[#293d42]/20 bg-[#17282e] shadow-[0_24px_70px_-35px_rgba(20,37,42,0.65)]"
            aria-label="Kanvas kantor virtual 2D pixel art"
        />
    );
}
