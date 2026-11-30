import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.brand}>HomeRun</Text>
      <Text style={styles.subtitle}>Household expenses</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F7F5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  brand: {
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#111111',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 16,
    color: '#6B6B6B',
  },
});
