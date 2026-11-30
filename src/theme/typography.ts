import { TextStyle } from 'react-native';

export const fontFamilies = {
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemiBold: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  display: 'Outfit_600SemiBold',
  displayBold: 'Outfit_700Bold',
} as const;

export const typography = {
  heroAmount: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 44,
    lineHeight: 52,
    letterSpacing: -1.2,
  } satisfies TextStyle,
  brand: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  title: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
  } satisfies TextStyle,
  section: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamilies.sans,
    fontSize: 16,
    lineHeight: 24,
  } satisfies TextStyle,
  bodyMedium: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 16,
    lineHeight: 24,
  } satisfies TextStyle,
  caption: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
    lineHeight: 20,
  } satisfies TextStyle,
  label: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 14,
    lineHeight: 20,
  } satisfies TextStyle,
  button: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 16,
    lineHeight: 20,
  } satisfies TextStyle,
} as const;
