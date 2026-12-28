import { requireOptionalNativeModule } from 'expo';

type OmniNative = {
  hasNotificationAccess(): boolean;
  openNotificationAccess(): void;
  installedApps(apps: string[]): string[];
  setWatchedApps(apps: string[]): void;
  readCaptured(): string;
  removeCaptured(ids: string[]): void;
  setWidget(json: string): void;
  listen(language: string, prompt: string): Promise<string | null>;
};

/** Null di web dan iOS. */
export const native = requireOptionalNativeModule<OmniNative>('OmniNative');
