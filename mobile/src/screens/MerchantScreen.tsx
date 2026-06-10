import React, { useEffect, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { styles } from "../styles";

export function MerchantScreen({ route }: any) {
  const merchant = route.params.merchant;
  const [branches, setBranches] = useState<any[]>([]);
  const [branch, setBranch] = useState<any | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const loadInventory = async (branchId?: string | null) => {
    const { data } = await api.get("/inventory/available", { params: { merchantId: merchant._id, branchId: branchId ?? (merchant.requiresBranches ? undefined : "null") } });
    setItems(data.data.items);
  };
  useEffect(() => {
    if (merchant.requiresBranches) api.get(`/branches/merchant/${merchant._id}`).then(({ data }) => { setBranches(data.data.items); setBranch(data.data.items[0]); loadInventory(data.data.items[0]?._id); });
    else loadInventory(null);
  }, []);
  const add = async (inventoryId: string) => {
    await api.post("/carts/items", { inventoryId, quantity: 1 });
    Alert.alert("Added", "Offer added to your cart.");
  };
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{merchant.name}</Text>
      {merchant.requiresBranches && <FlatList horizontal data={branches} keyExtractor={(b) => b._id} renderItem={({ item }) => <Pressable style={[styles.card, { marginRight: 8 }]} onPress={() => { setBranch(item); loadInventory(item._id); }}><Text>{item.name}</Text></Pressable>} />}
      <FlatList
        data={items}
        keyExtractor={(item) => item._id}
        ListEmptyComponent={<EmptyState label={merchant.requiresBranches && !branch ? "Select a branch to view offers." : "No active offers."} />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={{ fontSize: 17, fontWeight: "800" }}>{item.productId?.name}</Text>
            <Text style={styles.subtitle}>{item.quantityAvailable} in stock</Text>
            <View style={styles.row}>
              <View><Text style={styles.oldPrice}>{item.originalPrice} {item.currency}</Text><Text style={styles.price}>{item.discountedPrice} {item.currency}</Text></View>
              <Pressable style={styles.button} onPress={() => add(item._id)}><Text style={styles.buttonText}>Add</Text></Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}
