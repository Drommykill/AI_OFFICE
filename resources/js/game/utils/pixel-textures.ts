import type Phaser from 'phaser';
import {
    AGENT_VISUAL_SPECS,
    OFFICE_PALETTE,
    TILE_SIZE,
} from '../config/office-config';
import type { AgentVisualSpec } from '../config/office-config';

function toHexColor(color: number): string {
    return `#${color.toString(16).padStart(6, '0')}`;
}

function createCanvasTexture(
    scene: Phaser.Scene,
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
): void {
    if (scene.textures.exists(key)) {
        return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');

    if (!ctx) {
        return;
    }

    ctx.imageSmoothingEnabled = false;
    draw(ctx);

    scene.textures.addCanvas(key, canvas);
}

function drawAgentSprite(
    ctx: CanvasRenderingContext2D,
    spec: AgentVisualSpec,
    frameIndex: 0 | 1,
): void {
    const bobY = frameIndex === 1 ? -1 : 0;

    // Shadow
    ctx.fillStyle = 'rgba(20, 22, 34, 0.35)';
    ctx.fillRect(4, 14, 8, 2);

    // Legs
    ctx.fillStyle = '#25293a';
    ctx.fillRect(5, 11 + bobY, 2, 3);
    ctx.fillRect(9, 11 + bobY, 2, 3);

    // Torso
    ctx.fillStyle = toHexColor(spec.shirtHex);
    ctx.fillRect(4, 7 + bobY, 8, 5);

    // Role accent badge / tie / stripe
    ctx.fillStyle = toHexColor(spec.accentHex);
    ctx.fillRect(7, 8 + bobY, 2, 3);

    // Head
    ctx.fillStyle = '#f1c7a6';
    ctx.fillRect(5, 2 + bobY, 6, 5);

    // Eyes
    ctx.fillStyle = '#1b1d29';
    ctx.fillRect(6, 4 + bobY, 1, 1);
    ctx.fillRect(9, 4 + bobY, 1, 1);

    // Hair
    ctx.fillStyle = toHexColor(spec.hairHex);
    ctx.fillRect(4, 1 + bobY, 8, 2);
    ctx.fillRect(4, 2 + bobY, 1, 3);
    ctx.fillRect(11, 2 + bobY, 1, 3);
}

export function generateOfficeTextures(scene: Phaser.Scene): void {
    createCanvasTexture(scene, 'tile_wood', TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.woodFloor);
        ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

        ctx.fillStyle = '#a4774d';
        ctx.fillRect(0, 7, TILE_SIZE, 1);
        ctx.fillRect(0, 15, TILE_SIZE, 1);

        ctx.fillStyle = '#c89c70';
        ctx.fillRect(3, 1, 5, 1);
        ctx.fillRect(10, 9, 5, 1);
    });

    createCanvasTexture(scene, 'tile_wall', TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.wall);
        ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

        ctx.fillStyle = '#3c3f5c';
        ctx.fillRect(0, 0, TILE_SIZE, 3);

        ctx.fillStyle = '#222436';
        ctx.fillRect(0, 14, TILE_SIZE, 2);
    });

    createCanvasTexture(scene, 'prop_desk', TILE_SIZE * 2, TILE_SIZE, (ctx) => {
        ctx.fillStyle = '#7c5332';
        ctx.fillRect(1, 3, 30, 12);

        ctx.fillStyle = '#9b6b43';
        ctx.fillRect(2, 4, 28, 3);

        // Paper note
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(5, 8, 5, 4);
    });

    createCanvasTexture(scene, 'prop_chair', TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = '#383d54';
        ctx.fillRect(4, 3, 8, 4);
        ctx.fillStyle = '#4c5370';
        ctx.fillRect(4, 7, 8, 6);
    });

    createCanvasTexture(scene, 'prop_monitor', TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = '#222536';
        ctx.fillRect(3, 3, 10, 7);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.screenBlue);
        ctx.fillRect(4, 4, 8, 5);
        ctx.fillStyle = '#4a5068';
        ctx.fillRect(7, 10, 2, 3);
        ctx.fillRect(5, 13, 6, 2);
    });

    createCanvasTexture(scene, 'prop_plant', TILE_SIZE, TILE_SIZE, (ctx) => {
        // Pot
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.accentRed);
        ctx.fillRect(5, 10, 6, 5);
        // Leaves
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.plantGreen);
        ctx.fillRect(3, 5, 10, 5);
        ctx.fillStyle = '#68a873';
        ctx.fillRect(5, 3, 6, 4);
    });

    createCanvasTexture(
        scene,
        'prop_rug',
        TILE_SIZE * 4,
        TILE_SIZE * 2,
        (ctx) => {
            ctx.fillStyle = '#564759';
            ctx.fillRect(0, 0, TILE_SIZE * 4, TILE_SIZE * 2);
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.highlightGold);
            ctx.fillRect(2, 2, TILE_SIZE * 4 - 4, 1);
            ctx.fillRect(2, TILE_SIZE * 2 - 3, TILE_SIZE * 4 - 4, 1);
        },
    );

    for (const spec of AGENT_VISUAL_SPECS) {
        createCanvasTexture(
            scene,
            `agent_${spec.role}_0`,
            TILE_SIZE,
            TILE_SIZE,
            (ctx) => {
                drawAgentSprite(ctx, spec, 0);
            },
        );
        createCanvasTexture(
            scene,
            `agent_${spec.role}_1`,
            TILE_SIZE,
            TILE_SIZE,
            (ctx) => {
                drawAgentSprite(ctx, spec, 1);
            },
        );
    }
}
