import React, { useEffect, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";

export function CartScreen() {
  const [carts, setCarts] = useState<any[]>([]);
  const load = async () => setCarts((await api.get("/carts")).data.data.items);
  useEffect(() => { load(); }, []);
  const checkout = async (cartId: string) => {
    await api.post(`/carts/${cartId}/checkout`, { fulfillmentMethod: "pickup" });
    Alert.alert("Order created", "Your pickup code is available in orders.");
    load();
  };
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Carts</Text>
      <FlatList data={carts} keyExtractor={(item) => item._id} ListEmptyComponent={<EmptyState label="Your carts are empty." />} renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={{ fontWeight: "800" }}>{item.merchantId?.name ?? "Merchant cart"}</Text>
          {item.items.map((cartItem: any) => <Text key={cartItem._id} style={styles.subtitle}>{cartItem.productSnapshot.name} x {cartItem.quantity}</Text>)}
          <View style={styles.row}><Text style={styles.price}>{item.subtotal} IQD</Text><Pressable style={styles.button} onPress={() => checkout(item._id)}><Text style={styles.buttonText}>Checkout</Text></Pressable></View>
        </View>
      )} />
    </View>
  );
}
