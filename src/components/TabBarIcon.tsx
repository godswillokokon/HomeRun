import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

type TabBarIconProps = {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
};

export function TabBarIcon({ name, color, focused }: TabBarIconProps) {
  return (
    <View style={[styles.wrap, focused && styles.wrapFocused]}>
      <Ionicons name={name} size={22} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 28,
  },
  wrapFocused: {
    opacity: 1,
  },
});
