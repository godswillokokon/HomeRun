import * as ImagePicker from 'expo-image-picker';

export type OcrOutcome =
  | { ok: true; lines: string[] }
  | {
      ok: false;
      reason: 'cancelled' | 'unsupported' | 'permission' | 'error';
      message?: string;
    };

type TextExtractorModule = {
  isSupported?: boolean;
  extractTextFromImage?: (uri: string) => Promise<string[]>;
};

function loadExtractor(): TextExtractorModule | null {
  try {
    // Lazy require so Expo Go does not crash when native OCR is absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-text-extractor') as TextExtractorModule;
  } catch {
    return null;
  }
}

export function isOnDeviceOcrAvailable(): boolean {
  const mod = loadExtractor();
  return Boolean(mod?.isSupported && mod?.extractTextFromImage);
}

export async function captureAndExtractText(
  source: 'camera' | 'library',
): Promise<OcrOutcome> {
  const extractor = loadExtractor();
  if (!extractor?.isSupported || !extractor.extractTextFromImage) {
    return {
      ok: false,
      reason: 'unsupported',
      message:
        'On-device OCR requires an iOS dev build. Use Paste text in Expo Go.',
    };
  }

  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!perm.granted) {
    return {
      ok: false,
      reason: 'permission',
      message:
        source === 'camera'
          ? 'Camera permission is required to scan receipts.'
          : 'Photo library permission is required to pick a receipt.',
    };
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return { ok: false, reason: 'cancelled' };
  }

  const uri = result.assets[0].uri;
  try {
    const lines = await extractor.extractTextFromImage(uri);
    return { ok: true, lines };
  } catch (e) {
    return {
      ok: false,
      reason: 'error',
      message: `OCR failed: ${(e as Error).message}`,
    };
  }
}
