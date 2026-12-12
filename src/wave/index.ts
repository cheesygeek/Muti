import { WAVE_MODE } from "../config/wave.js";
import { mockWaveClient } from "./mockClient.js";
import { realWaveClient } from "./realClient.js";
import type { WaveClient } from "./types.js";

export const wave: WaveClient = WAVE_MODE === "live" ? realWaveClient : mockWaveClient;
export { WaveError } from "./types.js";
