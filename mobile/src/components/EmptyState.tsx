import React from "react";
import { Text, View } from "react-native";
import { styles } from "../styles";

export function EmptyState({ label }: { label: string }) {
  return <View style={styles.card}><Text style={styles.subtitle}>{label}</Text></View>;
}
