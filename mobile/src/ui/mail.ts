import Constants from 'expo-constants';
import { Linking } from 'react-native';

import { SUPPORT_EMAIL } from '@/content/legal';

import { notify } from './notify';

/** A phone without a mail app still shows the address. */
export const openMail = (): void => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Kök ${Constants.expoConfig?.version ?? ''}`)}`)
  .catch(() => notify('Bize yaz', SUPPORT_EMAIL));
