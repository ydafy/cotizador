import * as Linking from 'expo-linking';

/**
 * Opens a wa.me link: WhatsApp when it is installed, the browser otherwise.
 * False when the device could not open it.
 */
export async function openWhatsapp(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
