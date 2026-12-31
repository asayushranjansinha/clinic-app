// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ConfigContext, ExpoConfig } from 'expo/config';
import { AndroidConfig, withAndroidColors, withAndroidStyles } from 'expo/config-plugins';
import { brand } from './src/brand.ts';

/** app.json describes the sample clinic. A build for another clinic brings its own name and ID. */
export default function appConfig({ config }: ConfigContext): ExpoConfig {
  const id = process.env.CLINIC_APP_ID ?? config.android!.package!;
  return withAndroidAccent({
    ...config,
    name: brand.clinicName,
    slug: config.slug!,
    ios: { ...config.ios, bundleIdentifier: id },
    android: { ...config.android, package: id },
  });
}

/** Gives Android's own calendars, questions and text cursors the clinic's color. */
function withAndroidAccent(config: ExpoConfig): ExpoConfig {
  const { assignColorValue } = AndroidConfig.Colors;
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  const withColor = withAndroidColors(config, (mod) => {
    mod.modResults = assignColorValue(mod.modResults, { name: 'accent', value: brand.colors.highlight });
    return mod;
  });
  return withAndroidStyles(withColor, (mod) => {
    mod.modResults = assignStylesValue(mod.modResults, {
      add: true,
      name: 'colorAccent',
      value: '@color/accent',
      parent: getAppThemeGroup(),
    });
    return mod;
  });
}
