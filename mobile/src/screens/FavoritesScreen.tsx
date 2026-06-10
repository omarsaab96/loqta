import React, { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";

export function FavoritesScreen() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { api.get("/favorites").then(({ data }) => setItems(data.data.items)); }, []);
  return <View style={styles.screen}><Text style={styles.title}>Favorites</Text><FlatList data={items} keyExtractor={(i) => i._id} ListEmptyComponent={<EmptyState label="Favorite merchants and offers appear here." />} renderItem={({ item }) => <View style={styles.card}><Text>{item.type}</Text><Text style={styles.subtitle}>{item.merchantId?.name ?? item.productId?.name}</Text></View>} /></View>;
}
