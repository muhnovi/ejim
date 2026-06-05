import AsyncStorage from "@react-native-async-storage/async-storage";

export type Village = {
  id: string;
  name: string;
  nominalIuran?: number;
};

const ACTIVE_VILLAGE_KEY = "jimpitanActiveVillage";
const DEFAULT_NOMINAL_IURAN = 500;

const slugifyVillage = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export const villageService = {
  makeVillageId: (name: string) => slugifyVillage(name) || `desa-${Date.now()}`,

  getActiveVillage: async (): Promise<Village | null> => {
    const raw = await AsyncStorage.getItem(ACTIVE_VILLAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  getActiveVillageId: async (): Promise<string | null> => {
    const village = await villageService.getActiveVillage();
    return village?.id || null;
  },

  getActiveNominalIuran: async (): Promise<number> => {
    const village = await villageService.getActiveVillage();
    return village?.nominalIuran || DEFAULT_NOMINAL_IURAN;
  },

  setActiveVillage: async (village: Village): Promise<void> => {
    await AsyncStorage.setItem(ACTIVE_VILLAGE_KEY, JSON.stringify(village));
  },

  clearActiveVillage: async (): Promise<void> => {
    await AsyncStorage.removeItem(ACTIVE_VILLAGE_KEY);
  },
};
