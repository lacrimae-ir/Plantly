export interface ElectronAppInfo {
  appName: string;
  appVersion: string;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  backendUrl: string;
}

export interface ElectronAPI {
  getAppInfo: () => Promise<ElectronAppInfo>;
  ping: (message: string) => Promise<string>;
  minimizeWindow?: () => void;
  closeWindow?: () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
