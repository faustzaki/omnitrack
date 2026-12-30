import { requireOptionalNativeModule } from 'expo';

type OmniNative = {
  hasNotificationAccess(): boolean;
  openNotificationAccess(): void;
  installedApps(apps: string[]): string[];
  setWatchedApps(apps: string[]): void;
  reconnectListener(): void;
  setNotifyRules(json: string): void;
  readRecent(): string;
  readCaptured(): string;
  removeCaptured(ids: string[]): void;
  setWidget(json: string): void;
  listen(language: string, prompt: string): Promise<string | null>;
};

/** Null di web dan iOS. */
export const native = requireOptionalNativeModule<OmniNative>('OmniNative');
