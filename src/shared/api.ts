import type { PackedBuild } from './codec.ts';
import type { Sky } from './day.ts';
import type { Conditions } from './sim/tide.ts';
import type { Action } from './sim/tools.ts';

export type Score = { name: string; ticks: number; survived: boolean };

// What the player has done today (null = not played yet).
export type Mine = Score & { rank: number; streak: number };

export type TodayResponse = {
  day: string;
  number: number;
  name: string; // the tide's name
  sky: Sky;
  conditions: Conditions;
  triesLeft: number; // scored tides left today
  username: string | null; // null = logged out: practice only
  me: Mine | null;
  top: Score[]; // today's best few
  total: number; // castles scored today
  nextInMs: number;
};

export type CastleRequest = {
  day: string;
  build: PackedBuild;
  actions: Action[];
};
export type CastleResponse = {
  me: Mine; // best of today
  top: Score[];
  total: number;
  triesLeft: number;
  ticks: number; // this try
  survived: boolean;
  best: boolean; // this try beat the earlier ones
};

export type ChampionResponse = {
  name: string;
  ticks: number;
  build: PackedBuild;
  actions: Action[];
} | null;

export type ShareResponse = { ok: boolean; message: string };

export type ErrorResponse = { error: string };
