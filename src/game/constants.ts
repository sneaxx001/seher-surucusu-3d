// ---- World layout constants ----
export const CELL = 64; // distance between road centers
export const ROAD_W = 16;
export const HALF_ROAD = 8;
export const GRID = 10; // blocks per side
export const CITY_MIN = -320; // first road line
export const CITY_MAX = 320; // last road line
export const BLOCK = CELL - ROAD_W; // 48
export const SIDEWALK = 3;
export const CURB_H = 0.15;
export const PROMENADE_Z1 = 328;
export const RAIL_Z = 360;
export const COAST_Z = 362;
export const LOOP = 448;
export const WORLD_LIMIT = 505;
export const CHUNK = 128;
export const GRAVITY = 22;

export const roadLine = (i: number) => CITY_MIN + CELL * i;

// ground types
export const G_ROAD = 0;
export const G_GRASS = 1;
export const G_SAND = 2;
export const G_WATER = 3;

// ---- Cars ----
export type CarId = 'seyyah' | 'taksi' | 'polis' | 'qafqaz' | 'xezer' | 'alov';
export type CarModelType = 'sedan' | 'taxi' | 'police' | 'suv' | 'sport' | 'super' | 'van';

export interface CarSpec {
  id: CarId;
  name: string;
  desc: string;
  price: number;
  color: number;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  turn: number; // max steering angle (rad)
  grip: number; // lateral grip
  nitro: number; // nitro power multiplier
  offroad: number; // 0..1
  model: CarModelType;
}

export const CARS: CarSpec[] = [
  { id: 'seyyah', name: 'Səyyah', desc: 'Etibarlı və rahat şəhər sedanı', price: 0, color: 0x2f7de1, maxSpeed: 46, accel: 13, turn: 0.58, grip: 7.5, nitro: 1, offroad: 0.3, model: 'sedan' },
  { id: 'taksi', name: 'Bakı Taksi', desc: 'Məşhur bənövşəyi London taksisi', price: 600, color: 0x6b2fa0, maxSpeed: 45, accel: 12.5, turn: 0.62, grip: 8, nitro: 1, offroad: 0.3, model: 'taxi' },
  { id: 'polis', name: 'Polis', desc: 'Sirena və işıqlarla sürətli patrul', price: 1800, color: 0xf2f4f7, maxSpeed: 55, accel: 16, turn: 0.56, grip: 8.5, nitro: 1.1, offroad: 0.4, model: 'police' },
  { id: 'qafqaz', name: 'Qafqaz 4x4', desc: 'Yolsuzluq kralı - çəmənlikdə yavaşımır', price: 3000, color: 0x3f6b3a, maxSpeed: 49, accel: 14, turn: 0.52, grip: 8.5, nitro: 1, offroad: 1, model: 'suv' },
  { id: 'xezer', name: 'Xəzər GT', desc: 'Güclü idman avtomobili', price: 6000, color: 0xe63946, maxSpeed: 64, accel: 20, turn: 0.54, grip: 9.5, nitro: 1.2, offroad: 0.2, model: 'sport' },
  { id: 'alov', name: 'Alov X', desc: 'Hiperkar - alov kimi sürətli', price: 15000, color: 0xff7a00, maxSpeed: 80, accel: 27, turn: 0.52, grip: 10.5, nitro: 1.35, offroad: 0.15, model: 'super' },
];

export const PAINTS = [0xe63946, 0xff7a00, 0xf4c542, 0x2a9d8f, 0x2f7de1, 0x6b2fa0, 0xf2f4f7, 0x1d1f24, 0x8d99ae, 0x3f6b3a];

export const COIN_VALUE = 25;

export type Quality = 'low' | 'medium' | 'high';
export type TimeMode = 'day' | 'night' | 'cycle';
export type Steering = 'buttons' | 'tilt';

export interface Settings {
  quality: Quality;
  sound: boolean;
  timeMode: TimeMode;
  steering: Steering;
}
