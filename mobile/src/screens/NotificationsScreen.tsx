import React, { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";

export function NotificationsScreen() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { api.get("/notifications").then(({ data }) => setItems(data.data.items)); }, []);
  return <View style={styles.screen}><Text style={styles.title}>Notifications</Text><FlatList data={items} keyExtractor={(i) => i._id} ListEmptyComponent={<EmptyState label="No notifications yet." />} renderItem={({ item }) => <View style={styles.card}><Text style={{ fontWeight: "800" }}>{item.title}</Text><Text style={styles.subtitle}>{item.body}</Text></View>} /></View>;
}
