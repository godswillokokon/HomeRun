import { Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, typography } from '@/theme';

type TextLinkProps = {
  label: string;
  onPress: () => void;
  tone?: 'accent' | 'danger' | 'secondary';
  style?: StyleProp<TextStyle>;
};

export function TextLink({
  label,
  onPress,
  tone = 'accent',
  style,
}: TextLinkProps) {
  const color =
    tone === 'danger'
      ? colors.danger
      : tone === 'secondary'
        ? colors.textSecondary
        : colors.accent;

  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={[styles.link, { color }, style]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    ...typography.label,
  },
});
