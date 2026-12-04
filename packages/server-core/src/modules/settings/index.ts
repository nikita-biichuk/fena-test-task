// Public surface of the settings module.
/** Settings module. */
export { SettingsModule } from './settings.module';
/** Reads and changes runtime settings. */
export { SettingsService } from './settings.service';
/** How long a process caches the settings table, in milliseconds. */
export { SETTINGS_CACHE_TTL_MS } from './settings.service';
/** Inserts missing settings with their defaults, never overwriting an edited one. */
export { seedSettings } from './settings.seed';
