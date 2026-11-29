// Engine du métro de Paris : calque 3D (tunnels, stations, rames), mouvement des rames, temps réel, itinéraire en métro.
export { MetroLayer, METRO_BBOX, cameraOverMetro } from './metro.layer.js';
export { PROFILES, lineLabel, lineMode, headwayS, hopDistanceAt, hopTimeS, kmAt, pointAtKm, profileOf, serviceDay, timetable, trainsOnPattern } from './metro.motion.js';
export { nearMetro, routeMetro } from './metro.routing.js';
export { ROAD_OF, VEHICLES, planDeplacement, roadSegment } from './deplacement.js';
export { LIVE_TTL_MS, boardText, calcPassages, liveOffsets, mergePassages, preparePatterns, minutesUntil, sameTerminus, stationKey } from './metro.live.js';
