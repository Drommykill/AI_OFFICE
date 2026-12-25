import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/config/office-config';
import { OfficeScene } from '../game/scenes/office-scene';

export function OfficeCanvas() {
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
            scene: [OfficeScene],
            scale: {
                mode: Phaser.Scale.RESIZE,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
        };

        const game = new Phaser.Game(config);

        return () => {
            game.destroy(true);
        };
    }, []);

    return (
        <div
            ref={containerRef}
            className="relative h-full min-h-[480px] w-full overflow-hidden rounded-xl border border-[#2e3047]/20 bg-[#2e3047]"
            aria-label="Kanvas kantor virtual 2D pixel art"
        />
    );
}
