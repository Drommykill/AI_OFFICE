import { FURNITURE_ZONES } from '../config/office-config';
import type { GridPosition } from '../config/office-config';

export function getBlockedFurnitureTiles(): GridPosition[] {
    return FURNITURE_ZONES.flatMap((zone) =>
        zone.blockedTiles.map((tile) => ({ ...tile })),
    );
}
