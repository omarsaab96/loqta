import React, { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";

export function OrdersScreen() {
  const [orders, setOrders] = useState<any[]>([]);
  useEffect(() => { api.get("/orders/mine").then(({ data }) => setOrders(data.data.items)); }, []);
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Orders</Text>
      <FlatList data={orders} keyExtractor={(item) => item._id} ListEmptyComponent={<EmptyState label="No orders yet." />} renderItem={({ item }) => (
        <View style={styles.card}>
          <View style={styles.row}><Text style={{ fontWeight: "800" }}>{item.orderNumber}</Text><Text style={styles.badge}>{item.status}</Text></View>
          <Text style={styles.price}>{item.total} {item.currency}</Text>
          {item.pickupCode && <Text style={{ fontSize: 24, fontWeight: "800", marginTop: 8 }}>Pickup: {item.pickupCode}</Text>}
          <Text style={styles.subtitle}>{item.statusHistory?.map((s: any) => s.status).join(" -> ")}</Text>
        </View>
      )} />
    </View>
  );
}
