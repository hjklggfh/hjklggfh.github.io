import type { BiomeId, WeatherType } from '../types/game';

const SHICHEN = ['子时', '丑时', '寅时', '卯时', '辰时', '巳时', '午时', '未时', '申时', '酉时', '戌时', '亥时'];

export class AtmosphereSystem {
  public timeOfDay = 0.34; // 0..1 (0.34 约辰时晨光，清丽通透)
  public weather: WeatherType = 'clear';
  private weatherTimer = 42;
  private lastBiome: BiomeId = 'qingyun';

  update(dt: number, biome: BiomeId, inTribulation: boolean): void {
    // 完整一昼夜约 6 分钟，节奏舒缓宜人
    this.timeOfDay = (this.timeOfDay + dt / 360) % 1;

    if (inTribulation) {
      this.weather = 'rain';
      return;
    }

    if (biome !== this.lastBiome) {
      this.lastBiome = biome;
      this.pickWeatherForBiome(biome);
      this.weatherTimer = 35;
      return;
    }

    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.pickWeatherForBiome(biome);
      this.weatherTimer = 32 + Math.random() * 28;
    }
  }

  private pickWeatherForBiome(biome: BiomeId): void {
    const r = Math.random();
    if (biome === 'shuangxue') {
      this.weather = r < 0.78 ? 'snow' : 'mist';
    } else if (biome === 'fentian') {
      this.weather = 'embers';
    } else if (biome === 'bibo') {
      this.weather = r < 0.45 ? 'rain' : r < 0.8 ? 'mist' : 'clear';
    } else if (biome === 'youhuang') {
      this.weather = r < 0.65 ? 'mist' : 'clear';
    } else {
      this.weather = r < 0.65 ? 'clear' : r < 0.88 ? 'mist' : 'rain';
    }
  }

  getTimeLabel(): string {
    const idx = Math.floor(this.timeOfDay * 12) % 12;
    return SHICHEN[idx];
  }

  getAmbientOverlay(inTribulation: boolean, isCave: boolean): { color: string; alpha: number } {
    if (inTribulation) {
      return { color: 'rgba(18, 12, 40, 1)', alpha: 0.42 };
    }
    if (isCave) {
      return { color: 'rgba(10, 18, 24, 1)', alpha: 0.24 };
    }
    // 晨 0.25~0.35 暖金；日 0.35~0.68 清亮；昏 0.68~0.80 琥珀；夜 0.80~0.25 幽蓝（不过暗，保持视野清澈）
    const t = this.timeOfDay;
    if (t >= 0.34 && t <= 0.66) {
      return { color: 'rgba(255, 248, 224, 1)', alpha: 0.03 };
    }
    if (t > 0.66 && t <= 0.8) {
      const k = Math.sin(((t - 0.66) / 0.14) * Math.PI);
      return { color: 'rgba(230, 130, 68, 1)', alpha: 0.12 * k };
    }
    if (t >= 0.2 && t < 0.34) {
      const k = Math.sin(((t - 0.2) / 0.14) * Math.PI);
      return { color: 'rgba(245, 200, 120, 1)', alpha: 0.1 * k };
    }
    return { color: 'rgba(12, 24, 42, 1)', alpha: 0.22 };
  }
}
