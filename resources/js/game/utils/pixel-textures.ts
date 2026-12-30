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
    const role = blueprint.id;
    const accent = toHexColor(fromHexColor(blueprint.accentHex));
    const jacket =
        role === 'manager' || role === 'analyst'
            ? '#344a55'
            : role === 'developer'
              ? '#365a4d'
              : accent;
    const skin =
        role === 'researcher' || role === 'secretary'
            ? '#c98969'
            : role === 'designer' || role === 'qa_tester'
              ? '#e5ad87'
              : '#d59a75';
    const hair =
        role === 'designer'
            ? '#382638'
            : role === 'secretary'
              ? '#4b3028'
              : role === 'researcher'
                ? '#402e2c'
                : '#292b35';

    ctx.fillStyle = 'rgba(20, 29, 34, 0.3)';
    ctx.beginPath();
    ctx.ellipse(16, 37, 12, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#24323a';
    ctx.fillRect(9, 31 + bobY, 5, 5);
    ctx.fillRect(18, 31 + bobY, 5, 5);
    ctx.fillStyle = '#e8d8c2';
    ctx.fillRect(8, 35 + bobY, 7, 2);
    ctx.fillRect(17, 35 + bobY, 7, 2);

    ctx.fillStyle = '#263841';
    ctx.fillRect(7, 18 + bobY, 18, 14);
    ctx.fillStyle = jacket;
    ctx.fillRect(8, 19 + bobY, 16, 11);
    ctx.fillRect(5, 21 + bobY, 4, 8);
    ctx.fillRect(23, 21 + bobY, 4, 8);
    ctx.fillStyle = '#f1d8bd';
    ctx.fillRect(13, 18 + bobY, 6, 3);
    ctx.fillStyle = role === 'manager' || role === 'analyst' ? '#f4c95d' : '#f2e8cf';
    ctx.fillRect(15, 21 + bobY, 2, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(9, 20 + bobY, 2, 8);

    ctx.fillStyle = skin;
    ctx.fillRect(10, 5 + bobY, 12, 12);
    ctx.fillRect(8, 9 + bobY, 2, 4);
    ctx.fillRect(22, 9 + bobY, 2, 4);
    ctx.fillStyle = '#f0b89a';
    ctx.fillRect(11, 13 + bobY, 3, 2);
    ctx.fillRect(19, 13 + bobY, 3, 2);

    ctx.fillStyle = hair;
    ctx.fillRect(9, 3 + bobY, 14, 5);
    ctx.fillRect(8, 5 + bobY, 3, 6);
    ctx.fillRect(21, 5 + bobY, 3, 5);

    if (role === 'designer') {
        ctx.fillRect(11, 6 + bobY, 7, 4);
        ctx.fillRect(19, 4 + bobY, 4, 7);
        ctx.fillStyle = '#e9c66c';
        ctx.fillRect(23, 11 + bobY, 2, 2);
    }

    if (role === 'secretary') {
        ctx.fillRect(12, 1 + bobY, 9, 3);
        ctx.fillStyle = '#e9c66c';
        ctx.fillRect(19, 2 + bobY, 3, 3);
    }

    if (role === 'developer') {
        ctx.fillStyle = '#3e5e56';
        ctx.fillRect(8, 3 + bobY, 16, 3);
        ctx.fillRect(7, 6 + bobY, 3, 4);
        ctx.fillRect(22, 6 + bobY, 3, 4);
    }

    ctx.fillStyle = '#26323a';
    ctx.fillRect(12, 9 + bobY, 2, 2);
    ctx.fillRect(19, 9 + bobY, 2, 2);
    ctx.fillStyle = '#754b46';
    ctx.fillRect(15, 13 + bobY, 3, 1);

    if (role === 'researcher' || role === 'analyst' || role === 'qa_tester') {
        ctx.strokeStyle = '#354552';
        ctx.lineWidth = 1;
        ctx.strokeRect(10, 8 + bobY, 5, 4);
        ctx.strokeRect(18, 8 + bobY, 5, 4);
        ctx.beginPath();
        ctx.moveTo(15, 10 + bobY);
        ctx.lineTo(18, 10 + bobY);
        ctx.stroke();
    }

    if (role === 'researcher') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(19, 24 + bobY, 3, 4);
    } else if (role === 'designer') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(10, 24 + bobY, 4, 3);
        ctx.fillStyle = '#5aa9e6';
        ctx.fillRect(11, 25 + bobY, 2, 1);
    } else if (role === 'qa_tester') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(19, 23 + bobY, 4, 4);
        ctx.fillStyle = '#4f8a5b';
        ctx.fillRect(20, 24 + bobY, 2, 1);
    } else if (role === 'secretary') {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(10, 24 + bobY, 4, 4);
        ctx.fillStyle = '#9b5de5';
        ctx.fillRect(11, 25 + bobY, 2, 2);
    } else if (role === 'developer') {
        ctx.fillStyle = '#f4c95d';
        ctx.fillRect(19, 22 + bobY, 3, 3);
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
            TILE_SIZE * 2,
            TILE_SIZE * 2.5,
            (ctx) => drawAgentSprite(ctx, blueprint, 0),
        );
        createCanvasTexture(
            scene,
            `agent_${blueprint.id}_1`,
            TILE_SIZE * 2,
            TILE_SIZE * 2.5,
            (ctx) => drawAgentSprite(ctx, blueprint, 1),
        );
    }
}
