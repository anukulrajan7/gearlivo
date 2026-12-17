import { StyleSheet, View } from 'react-native';

export function App() {
  return <View testID="app-root" style={styles.root} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
