import { Capacitor } from '@capacitor/core';

export * from './haptics';
export * from './install';

export type Platform = 'web' | 'ios' | 'android';
export const platform = (): Platform => Capacitor.getPlatform() as Platform;
export const isNative = (): boolean => Capacitor.isNativePlatform();
export * from './preferences';
export * from './shell';
