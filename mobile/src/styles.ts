import { StyleSheet } from "react-native";

export const colors = {
  ink: "#17202a",
  muted: "#667085",
  line: "#e2e6ec",
  bg: "#f6f7f9",
  card: "#ffffff",
  green: "#0e7c66",
  red: "#b42318"
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink, marginBottom: 14 },
  subtitle: { fontSize: 15, color: colors.muted },
  card: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 8, padding: 14, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  input: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 6, padding: 12, marginBottom: 10 },
  button: { backgroundColor: colors.green, padding: 12, borderRadius: 6, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "700" },
  price: { fontSize: 18, fontWeight: "800", color: colors.green },
  oldPrice: { color: colors.muted, textDecorationLine: "line-through" },
  badge: { backgroundColor: "#e8f3ef", color: colors.green, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, overflow: "hidden" }
});
