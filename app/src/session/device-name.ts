// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as Device from 'expo-device';

/** How this phone appears in the owner's list of signed-in phones. */
export const deviceName = Device.modelName ?? 'Unknown phone';
