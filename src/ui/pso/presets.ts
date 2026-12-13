import { presetFromData, type PsoPreset } from './presets-file';

export { presetFromData, type PsoPreset } from './presets-file';

const files = import.meta.glob('./presets/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export const presets: readonly PsoPreset[] = Object.keys(files)
  .sort()
  .map((path) => presetFromData(path.replace(/^.*\/(.*)\.json$/, '$1'), files[path]));
