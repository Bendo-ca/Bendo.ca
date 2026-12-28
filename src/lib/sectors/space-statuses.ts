/** Statuts d'un espace (ids stables). Sans dépendance : utilisable côté navigateur et côté serveur. */
export const SPACE_STATUS_IDS = ["vacant", "occupied", "reserved", "maintenance", "offline"] as const;
export type SpaceStatusId = (typeof SPACE_STATUS_IDS)[number];
