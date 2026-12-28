import type Phaser from 'phaser';
import {
    AGENT_BLUEPRINTS,
    OFFICE_PALETTE,
    TILE_SIZE,
} from '../config/office-config';
import type { AgentBlueprint } from '../config/office-config';

function toHexColor(color: number): string {
    return `#${color.toString(16).padStart(6, '0')}`;
}

function fromHexColor(color: string): number {
    return Number.parseInt(color.slice(1), 16);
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
    blueprint: AgentBlueprint,
    frameIndex: 0 | 1,
): void {
    const bobY = frameIndex === 1 ? -1 : 0;
    const accent = toHexColor(fromHexColor(blueprint.accentHex));
    const shirt =
        blueprint.id === 'manager' ? toHexColor(OFFICE_PALETTE.wall) : accent;

    ctx.fillStyle = 'rgba(20, 22, 34, 0.35)';
    ctx.fillRect(4, 14, 8, 2);

    ctx.fillStyle = '#25293a';
    ctx.fillRect(5, 11 + bobY, 2, 3);
    ctx.fillRect(9, 11 + bobY, 2, 3);

    ctx.fillStyle = shirt;
    ctx.fillRect(4, 7 + bobY, 8, 5);

    if (blueprint.id === 'developer') {
        ctx.fillStyle = '#33413c';
        ctx.fillRect(3, 6 + bobY, 10, 2);
    }

    ctx.fillStyle = accent;

    if (blueprint.id === 'manager' || blueprint.id === 'qa_tester') {
        ctx.fillRect(10, 8 + bobY, 2, 2);
    } else {
        ctx.fillRect(7, 8 + bobY, 2, 3);
    }

    ctx.fillStyle = '#f1c7a6';
    ctx.fillRect(5, 2 + bobY, 6, 5);

    ctx.fillStyle = '#1b1d29';
    ctx.fillRect(6, 4 + bobY, 1, 1);
    ctx.fillRect(9, 4 + bobY, 1, 1);

    ctx.fillStyle = '#3b2820';
    ctx.fillRect(4, 1 + bobY, 8, 2);
    ctx.fillRect(4, 2 + bobY, 1, 3);
    ctx.fillRect(11, 2 + bobY, 1, 3);

    if (blueprint.id === 'researcher') {
        ctx.fillStyle = '#283748';
        ctx.fillRect(5, 4 + bobY, 3, 1);
        ctx.fillRect(9, 4 + bobY, 3, 1);
    }

    if (blueprint.id === 'designer') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(5, 3 + bobY, 2, 1);
    }

    if (blueprint.id === 'secretary') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(4, 6 + bobY, 2, 3);
    }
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

    createCanvasTexture(scene, 'prop_book', 10, 8, (ctx) => {
        ctx.fillStyle = '#7f4e3b';
        ctx.fillRect(0, 1, 8, 6);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(2, 2, 5, 4);
        ctx.fillStyle = '#54433a';
        ctx.fillRect(3, 3, 3, 1);
    });

    createCanvasTexture(scene, 'prop_stylus', 12, 4, (ctx) => {
        ctx.fillStyle = '#383d54';
        ctx.fillRect(0, 1, 10, 2);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.accentRed);
        ctx.fillRect(9, 1, 3, 2);
    });

    createCanvasTexture(scene, 'prop_swatches', 12, 8, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(0, 0, 12, 8);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.screenBlue);
        ctx.fillRect(2, 2, 3, 2);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.plantGreen);
        ctx.fillRect(7, 2, 3, 2);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.accentRed);
        ctx.fillRect(2, 5, 3, 2);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.highlightGold);
        ctx.fillRect(7, 5, 3, 2);
    });

    createCanvasTexture(scene, 'prop_chart', 9, 8, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(0, 0, 9, 8);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.screenBlue);
        ctx.fillRect(2, 4, 1, 3);
        ctx.fillRect(4, 2, 1, 5);
        ctx.fillRect(6, 3, 1, 4);
    });

    createCanvasTexture(scene, 'prop_checklist', 8, 9, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(0, 0, 8, 9);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.accentRed);
        ctx.fillRect(1, 2, 2, 1);
        ctx.fillRect(1, 5, 2, 1);
        ctx.fillStyle = '#383d54';
        ctx.fillRect(4, 2, 3, 1);
        ctx.fillRect(4, 5, 3, 1);
    });

    createCanvasTexture(scene, 'prop_clipboard', 8, 10, (ctx) => {
        ctx.fillStyle = '#8a6344';
        ctx.fillRect(0, 0, 8, 10);
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
        ctx.fillRect(1, 2, 6, 7);
        ctx.fillStyle = '#383d54';
        ctx.fillRect(3, 0, 2, 2);
        ctx.fillRect(2, 4, 4, 1);
        ctx.fillRect(2, 6, 4, 1);
    });

    createCanvasTexture(
        scene,
        'prop_meeting_table',
        TILE_SIZE * 6,
        TILE_SIZE * 3,
        (ctx) => {
            ctx.fillStyle = '#6f4a35';
            ctx.fillRect(2, 3, TILE_SIZE * 6 - 4, TILE_SIZE * 3 - 6);
            ctx.fillStyle = '#a77a52';
            ctx.fillRect(4, 5, TILE_SIZE * 6 - 8, 5);
            ctx.fillStyle = '#8b6346';
            ctx.fillRect(4, 12, TILE_SIZE * 6 - 8, TILE_SIZE * 3 - 18);
            ctx.clearRect(TILE_SIZE, TILE_SIZE, TILE_SIZE * 4, TILE_SIZE);
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
            ctx.fillRect(TILE_SIZE + 5, 5, 12, 7);
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.screenBlue);
            ctx.fillRect(TILE_SIZE * 2 + 5, 5, 12, 7);
        },
    );

    createCanvasTexture(
        scene,
        'prop_pantry',
        TILE_SIZE * 4,
        TILE_SIZE * 2,
        (ctx) => {
            ctx.fillStyle = '#72513c';
            ctx.fillRect(1, 3, TILE_SIZE * 4 - 2, 12);
            ctx.fillStyle = '#b98b5e';
            ctx.fillRect(1, 2, TILE_SIZE * 4 - 2, 4);
            ctx.fillStyle = '#393d50';
            ctx.fillRect(7, 0, 8, 8);
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.paperCream);
            ctx.fillRect(9, 2, 4, 3);
            ctx.fillStyle = '#9b6b43';
            ctx.fillRect(3, 16, 5, 12);
            ctx.fillRect(TILE_SIZE * 4 - 8, 16, 5, 12);
        },
    );

    createCanvasTexture(scene, 'prop_plant', TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = toHexColor(OFFICE_PALETTE.accentRed);
        ctx.fillRect(5, 10, 6, 5);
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
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.loungeRug);
            ctx.fillRect(0, 0, TILE_SIZE * 4, TILE_SIZE * 2);
            ctx.fillStyle = toHexColor(OFFICE_PALETTE.highlightGold);
            ctx.fillRect(2, 2, TILE_SIZE * 4 - 4, 1);
            ctx.fillRect(2, TILE_SIZE * 2 - 3, TILE_SIZE * 4 - 4, 1);
        },
    );

    for (const blueprint of AGENT_BLUEPRINTS) {
        createCanvasTexture(
            scene,
            `agent_${blueprint.id}_0`,
            TILE_SIZE,
            TILE_SIZE,
            (ctx) => drawAgentSprite(ctx, blueprint, 0),
        );
        createCanvasTexture(
            scene,
            `agent_${blueprint.id}_1`,
            TILE_SIZE,
            TILE_SIZE,
            (ctx) => drawAgentSprite(ctx, blueprint, 1),
        );
    }
}
