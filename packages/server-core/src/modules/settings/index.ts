/** Settings module. */
export { SettingsModule } from './settings.module';
/** The public read of the settings meant for visitors, loaded by the API only. */
export { SettingsHttpModule } from './settings-http.module';
/** Reads and changes runtime settings. */
export { SettingsService } from './settings.service';
/** How long a process caches the settings table, in milliseconds. */
export { SETTINGS_CACHE_TTL_MS } from './settings.service';
/** Inserts missing settings with their defaults, never overwriting an edited one. */
export { seedSettings } from './settings.seed';
